import { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { wibDateKey, wibToUtc } from "@/lib/date";
import { generateToken } from "@/lib/token";
import { addDays } from "@/modules/finance/service";
import { CATCH_UP_DAYS, DECLINED_DAYS, FOLLOW_UP_DAYS, nextServiceDue, shouldQueuePeriodic, type ServiceInterval } from "./service";

// Antrean pengingat dari cron harian (SPEC 6.9). Idempoten: kunci unik (vehicleId, kind, dueDate) + createMany skipDuplicates.
// Pelanggan waOptOut dilewati. Run yang terlewat beberapa hari menyusul sampai CATCH_UP_DAYS.

const REVIEW_TOKEN_DAYS = 30;

export type ReminderRun = { periodic: number; followUp: number; declined: number; reviews: number; closed: number };

export async function generateReminders(now: Date, interval?: ServiceInterval): Promise<ReminderRun> {
  const today = wibDateKey(now);
  const dayStart = (key: string) => wibToUtc(key, "00:00");

  // Pengingat berkala yang masih antre ditutup kalau kendaraannya sudah servis lagi atau sudah booking.
  const closed = await db.$executeRaw`
    UPDATE service_reminder r SET status = 'BOOKED', note = COALESCE(r.note, 'Sudah servis/booking lagi'), "updatedAt" = now()
    WHERE r.status = 'QUEUED' AND r.kind IN ('PERIODIC', 'DECLINED_WORK') AND (
      EXISTS (
        SELECT 1 FROM work_order w WHERE w."vehicleId" = r."vehicleId" AND w.status <> 'CANCELLED' AND w.id IS DISTINCT FROM r."workOrderId"
          AND w."createdAt" > COALESCE((SELECT src."createdAt" FROM work_order src WHERE src.id = r."workOrderId"), r."createdAt")
      )
      OR EXISTS (SELECT 1 FROM booking b WHERE b."vehicleId" = r."vehicleId" AND b.status IN ('PENDING','CONFIRMED') AND b."slotStart" >= ${now})
    )`;

  // ── Berkala ──
  const vehicles = await db.vehicle.findMany({
    where: { lastServiceAt: { not: null }, customer: { waOptOut: false } },
    select: {
      id: true,
      customerId: true,
      lastServiceAt: true,
      lastOdometer: true,
      workOrders: { where: { status: { not: "CANCELLED" } }, orderBy: { createdAt: "desc" }, take: 6, select: { id: true, createdAt: true, odometerIn: true, status: true } },
      bookings: { where: { status: { in: ["PENDING", "CONFIRMED"] }, slotStart: { gte: now } }, take: 1, select: { id: true } },
    },
  });
  const periodic: Prisma.ServiceReminderCreateManyInput[] = [];
  for (const v of vehicles) {
    if (v.bookings.length > 0) continue;
    if (v.workOrders.some((w) => w.status !== "DONE")) continue; // sedang di bengkel
    const history = v.workOrders.map((w) => ({ date: wibDateKey(w.createdAt), km: w.odometerIn }));
    const lastKm = v.lastOdometer ?? v.workOrders[0]?.odometerIn ?? null;
    const due = nextServiceDue({ lastServiceDate: wibDateKey(v.lastServiceAt!), lastKm, history, interval });
    if (!shouldQueuePeriodic(due.dueDate, today)) continue;
    periodic.push({
      vehicleId: v.id,
      customerId: v.customerId,
      kind: "PERIODIC",
      dueDate: dayStart(due.dueDate),
      // WO sumber: servis terakhir. Penutupan otomatis membandingkan dengan WO ini, bukan jam pembuatan pengingat.
      workOrderId: v.workOrders[0]?.id ?? null,
      note: due.estimatedKm ? `Perkiraan ${due.basis === "km" ? "jarak" : "waktu"}: sekitar ${due.estimatedKm.toLocaleString("id-ID")} km` : null,
    });
  }

  // ── Tindak lanjut H+3 (dan link ulasan) ──
  const followFrom = dayStart(addDays(today, -FOLLOW_UP_DAYS - CATCH_UP_DAYS));
  const followTo = dayStart(addDays(today, -FOLLOW_UP_DAYS + 1));
  const done = await db.workOrder.findMany({
    where: { status: "DONE", pickedUpAt: { gte: followFrom, lt: followTo } },
    select: { id: true, vehicleId: true, customerId: true, pickedUpAt: true, customer: { select: { waOptOut: true } }, review: { select: { id: true } } },
  });
  const followUp: Prisma.ServiceReminderCreateManyInput[] = [];
  const reviews: Prisma.ReviewCreateManyInput[] = [];
  for (const wo of done) {
    if (!wo.review) {
      reviews.push({ token: generateToken(), tokenExpiresAt: new Date(now.getTime() + REVIEW_TOKEN_DAYS * 86_400_000), workOrderId: wo.id, customerId: wo.customerId });
    }
    if (wo.customer.waOptOut) continue;
    followUp.push({ vehicleId: wo.vehicleId, customerId: wo.customerId, kind: "FOLLOW_UP", dueDate: dayStart(addDays(wibDateKey(wo.pickedUpAt!), FOLLOW_UP_DAYS)), workOrderId: wo.id });
  }

  // ── Pekerjaan tertunda: 30 hari setelah estimasi ditolak, kalau belum kembali ──
  const declinedRows = await db.$queryRaw<Array<{ workOrderId: string; vehicleId: string; customerId: string; respondedAt: Date }>>(Prisma.sql`
    SELECT DISTINCT ON (w."vehicleId") w.id AS "workOrderId", w."vehicleId", w."customerId", e."respondedAt"
    FROM estimate_item ei
    JOIN estimate e ON e.id = ei."estimateId"
    JOIN work_order w ON w.id = e."workOrderId"
    JOIN customer c ON c.id = w."customerId"
    WHERE ei.decision = 'DECLINED' AND c."waOptOut" = false
      AND e."respondedAt" >= ${dayStart(addDays(today, -DECLINED_DAYS - CATCH_UP_DAYS))}
      AND e."respondedAt" < ${dayStart(addDays(today, -DECLINED_DAYS + 1))}
      AND NOT EXISTS (SELECT 1 FROM work_order w2 WHERE w2."vehicleId" = w."vehicleId" AND w2.status <> 'CANCELLED' AND w2."createdAt" > w."createdAt")
    ORDER BY w."vehicleId", e."respondedAt" DESC`);
  const declined: Prisma.ServiceReminderCreateManyInput[] = declinedRows.map((r) => ({
    vehicleId: r.vehicleId,
    customerId: r.customerId,
    kind: "DECLINED_WORK",
    dueDate: dayStart(addDays(wibDateKey(r.respondedAt), DECLINED_DAYS)),
    workOrderId: r.workOrderId,
  }));

  const [p, f, d, rv] = await db.$transaction([
    db.serviceReminder.createMany({ data: periodic, skipDuplicates: true }),
    db.serviceReminder.createMany({ data: followUp, skipDuplicates: true }),
    db.serviceReminder.createMany({ data: declined, skipDuplicates: true }),
    db.review.createMany({ data: reviews, skipDuplicates: true }),
  ]);
  return { periodic: p.count, followUp: f.count, declined: d.count, reviews: rv.count, closed };
}
