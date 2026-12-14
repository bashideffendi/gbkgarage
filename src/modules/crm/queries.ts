import { Prisma } from "@/generated/prisma/client";
import { normalizePhone } from "@/lib/phone";
import { normalizePlate } from "@/lib/plate";
import { DEFAULT_LOYALTY } from "@/modules/loyalty/service";
import type { SegmentKey } from "./service";
import { db } from "@/lib/db";
import { assertCan, can, type AuthUser } from "@/lib/rbac";

/** Ringkasan untuk "Hari Ini". MEKANIK tidak melihat data pelanggan → null. */
export async function getTodaySummary(user: AuthUser) {
  if (!can(user.role, "customer.read")) return null;
  const [customers, vehicles] = await Promise.all([db.customer.count(), db.vehicle.count()]);
  return { customers, vehicles };
}

// ── CRM (F6) ──


const DAY = 86_400_000;

/** ID pelanggan per segmen siap pakai (SPEC 7.8). Dibatasi supaya query tetap ringan. */
export async function segmentCustomerIds(segment: SegmentKey, now = new Date(), limit = 1000): Promise<string[]> {
  switch (segment) {
    case "jatuh-tempo": {
      const rows = await db.serviceReminder.findMany({ where: { kind: "PERIODIC", status: "QUEUED" }, distinct: ["customerId"], select: { customerId: true }, take: limit });
      return rows.map((r) => r.customerId);
    }
    case "lama": {
      const rows = await db.$queryRaw<Array<{ id: string }>>(Prisma.sql`
        SELECT c.id FROM customer c
        JOIN work_order w ON w."customerId" = c.id AND w.status <> 'CANCELLED'
        GROUP BY c.id HAVING MAX(w."createdAt") < ${new Date(now.getTime() - 182 * DAY)}
        ORDER BY MAX(w."createdAt") DESC LIMIT ${limit}`);
      return rows.map((r) => r.id);
    }
    case "tertunda": {
      const rows = await db.$queryRaw<Array<{ id: string }>>(Prisma.sql`
        SELECT DISTINCT w."customerId" AS id FROM estimate_item ei
        JOIN estimate e ON e.id = ei."estimateId" JOIN work_order w ON w.id = e."workOrderId"
        WHERE ei.decision = 'DECLINED' AND e."respondedAt" >= ${new Date(now.getTime() - 182 * DAY)}
          AND NOT EXISTS (SELECT 1 FROM work_order w2 WHERE w2."vehicleId" = w."vehicleId" AND w2.status <> 'CANCELLED' AND w2."createdAt" > w."createdAt")
        LIMIT ${limit}`);
      return rows.map((r) => r.id);
    }
    case "baru": {
      // Baru = kunjungan pertama dalam 30 hari terakhir (atau terdaftar 30 hari terakhir tanpa kunjungan sama sekali).
      const since = new Date(now.getTime() - 30 * DAY);
      const rows = await db.$queryRaw<Array<{ id: string }>>(Prisma.sql`
        SELECT c.id FROM customer c
        LEFT JOIN work_order w ON w."customerId" = c.id AND w.status <> 'CANCELLED'
        GROUP BY c.id, c."createdAt"
        HAVING COALESCE(MIN(w."createdAt"), c."createdAt") >= ${since}
        ORDER BY COALESCE(MIN(w."createdAt"), c."createdAt") DESC LIMIT ${limit}`);
      return rows.map((r) => r.id);
    }
  }
}

export async function listCustomers(user: AuthUser, opts: { q?: string; segment?: SegmentKey; page?: number } = {}) {
  assertCan(user, "customer.read");
  const take = 50;
  const page = Math.max(1, opts.page ?? 1);
  const q = opts.q?.trim() ?? "";
  const or: Prisma.CustomerWhereInput[] = [];
  if (q) {
    or.push({ name: { contains: q, mode: "insensitive" } });
    const phone = normalizePhone(q);
    if (phone) or.push({ phone: { contains: phone } });
    else if (/^\d{4,}$/.test(q)) or.push({ phone: { contains: q } });
    const plate = normalizePlate(q);
    if (plate) or.push({ vehicles: { some: { plate: { contains: plate } } } });
  }
  const where: Prisma.CustomerWhereInput = {
    ...(or.length ? { OR: or } : {}),
    ...(opts.segment ? { id: { in: await segmentCustomerIds(opts.segment) } } : {}),
  };
  const [total, rows] = await Promise.all([
    db.customer.count({ where }),
    db.customer.findMany({
      where,
      orderBy: [{ updatedAt: "desc" }],
      skip: (page - 1) * take,
      take,
      select: {
        id: true,
        name: true,
        phone: true,
        tags: true,
        waOptOut: true,
        createdAt: true,
        vehicles: { select: { plate: true, lastServiceAt: true } },
        _count: { select: { workOrders: true } },
      },
    }),
  ]);
  const points = rows.length
    ? await db.pointEntry.groupBy({ by: ["customerId"], where: { customerId: { in: rows.map((r) => r.id) } }, _sum: { delta: true } })
    : [];
  return {
    total,
    page,
    pages: Math.max(1, Math.ceil(total / take)),
    items: rows.map((r) => ({
      ...r,
      lastVisit: r.vehicles.reduce<Date | null>((m, v) => (v.lastServiceAt && (!m || v.lastServiceAt > m) ? v.lastServiceAt : m), null),
      points: points.find((p) => p.customerId === r.id)?._sum.delta ?? 0,
    })),
  };
}

export async function getCustomerProfile(user: AuthUser, id: string) {
  assertCan(user, "customer.read");
  const c = await db.customer.findUnique({
    where: { id },
    select: {
      id: true,
      name: true,
      phone: true,
      email: true,
      address: true,
      notes: true,
      tags: true,
      source: true,
      waOptOut: true,
      cardToken: true,
      createdAt: true,
      vehicles: { orderBy: { createdAt: "asc" }, select: { id: true, plate: true, generation: true, year: true, transmission: true, color: true, lastOdometer: true, lastServiceAt: true } },
      workOrders: {
        orderBy: { createdAt: "desc" },
        take: 30,
        select: {
          id: true,
          code: true,
          status: true,
          createdAt: true,
          pickedUpAt: true,
          odometerIn: true,
          complaint: true,
          vehicle: { select: { plate: true } },
          invoices: { where: { status: { not: "VOID" } }, select: { id: true, code: true, total: true, paidTotal: true, status: true } },
          estimates: { select: { respondedAt: true, items: { where: { decision: "DECLINED" }, select: { description: true, qty: true, unitPrice: true } } } },
        },
      },
      points: { orderBy: { at: "desc" }, take: 20, select: { id: true, delta: true, reason: true, note: true, at: true } },
      waLogs: { orderBy: { at: "desc" }, take: 20, select: { id: true, templateKey: true, at: true } },
      reviews: { where: { status: { not: "AWAITING" } }, orderBy: { submittedAt: "desc" }, take: 5, select: { id: true, rating: true, comment: true, status: true, submittedAt: true } },
      reminders: { where: { status: "QUEUED" }, orderBy: { dueDate: "asc" }, select: { id: true, kind: true, dueDate: true } },
    },
  });
  if (!c) return null;
  const balance = await db.pointEntry.aggregate({ where: { customerId: id }, _sum: { delta: true } });
  // Pekerjaan tertunda: item ditolak di WO terakhir tiap kendaraan.
  const pending = c.workOrders
    .filter((w, i, all) => all.findIndex((x) => x.vehicle.plate === w.vehicle.plate) === i)
    .flatMap((w) => w.estimates.flatMap((e) => e.items.map((it) => ({ plate: w.vehicle.plate, date: e.respondedAt, ...it }))));
  const spent = c.workOrders.reduce((s, w) => s + w.invoices.filter((i) => i.status === "PAID" || i.status === "PARTIAL").reduce((t, i) => t + i.paidTotal, 0), 0);
  return { ...c, pointBalance: balance._sum.delta ?? 0, pointValue: (balance._sum.delta ?? 0) * DEFAULT_LOYALTY.pointValue, pending, spent };
}
export type CustomerProfile = NonNullable<Awaited<ReturnType<typeof getCustomerProfile>>>;

export async function listReminders(user: AuthUser, opts: { status?: "QUEUED" | "DONE"; kind?: "PERIODIC" | "FOLLOW_UP" | "DECLINED_WORK" }, now = new Date()) {
  assertCan(user, "wa.send");
  const done = opts.status === "DONE";
  return db.serviceReminder.findMany({
    where: {
      status: done ? { in: ["SENT", "BOOKED", "SKIPPED"] } : "QUEUED",
      ...(done ? {} : { dueDate: { lt: new Date(now.getTime() + 8 * DAY) } }),
      ...(opts.kind ? { kind: opts.kind } : {}),
    },
    orderBy: done ? { updatedAt: "desc" } : { dueDate: "asc" },
    take: done ? 50 : 200,
    select: {
      id: true,
      kind: true,
      dueDate: true,
      status: true,
      note: true,
      sentAt: true,
      customer: { select: { id: true, name: true, waOptOut: true } },
      vehicle: { select: { plate: true, lastServiceAt: true, lastOdometer: true } },
    },
  });
}

export async function countRemindersDue(user: AuthUser, now = new Date()) {
  if (!can(user.role, "wa.send")) return 0;
  return db.serviceReminder.count({ where: { status: "QUEUED", dueDate: { lt: new Date(now.getTime() + 8 * DAY) } } });
}

export async function listCampaigns(user: AuthUser) {
  assertCan(user, "wa.send");
  const rows = await db.campaign.findMany({ orderBy: { createdAt: "desc" }, take: 50, select: { id: true, name: true, templateKey: true, filter: true, createdAt: true } });
  const counts = rows.length ? await db.campaignRecipient.groupBy({ by: ["campaignId", "status"], where: { campaignId: { in: rows.map((r) => r.id) } }, _count: true }) : [];
  return rows.map((r) => {
    const n = (s: string) => counts.find((c) => c.campaignId === r.id && c.status === s)?._count ?? 0;
    return { ...r, queued: n("QUEUED"), sent: n("SENT"), skipped: n("SKIPPED") };
  });
}

export async function getCampaign(user: AuthUser, id: string) {
  assertCan(user, "wa.send");
  return db.campaign.findUnique({
    where: { id },
    select: {
      id: true,
      name: true,
      templateKey: true,
      filter: true,
      createdAt: true,
      recipients: {
        orderBy: [{ status: "asc" }, { customer: { name: "asc" } }],
        select: { status: true, sentAt: true, customer: { select: { id: true, name: true, phone: true, waOptOut: true, vehicles: { select: { plate: true }, take: 2 } } } },
      },
    },
  });
}

export async function listReviewsForModeration(user: AuthUser, status: "PENDING" | "PUBLISHED" | "HIDDEN") {
  assertCan(user, "review.moderate");
  return db.review.findMany({
    where: { status },
    orderBy: { submittedAt: "desc" },
    take: 50,
    select: {
      id: true,
      rating: true,
      comment: true,
      allowPublish: true,
      status: true,
      publishedName: true,
      submittedAt: true,
      customer: { select: { id: true, name: true } },
      workOrder: { select: { code: true, vehicle: { select: { plate: true } } } },
    },
  });
}

export async function countPendingReviews(user: AuthUser) {
  if (!can(user.role, "review.moderate")) return 0;
  return db.review.count({ where: { status: "PENDING" } });
}
