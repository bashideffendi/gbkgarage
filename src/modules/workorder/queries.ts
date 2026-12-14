import { db } from "@/lib/db";
import { isTokenExpired, isTokenShape } from "@/lib/token";
import { assertCan, can, type AuthUser } from "@/lib/rbac";
import { estimateTotals, summarizeInspection, type InspectionStatusKey } from "@/modules/inspection/service";
import { thumbKeyOf } from "@/modules/media/service";
import { ACTIVE_WO_STATUSES, type WoStatus } from "./service";

// Query baca WO. Field sensitif difilter di sini sesuai peran (CLAUDE.md aturan 6):
// MEKANIK hanya WO yang ditugaskan, tanpa harga dan tanpa nomor HP. Harga modal tidak pernah dipilih.

function scopeFor(user: AuthUser) {
  return user.role === "MEKANIK" ? { mechanics: { some: { userId: user.id } } } : {};
}

export type BoardCard = {
  id: string;
  code: string;
  status: WoStatus;
  statusAt: Date;
  plate: string;
  generation: string;
  customerName: string;
  mechanics: Array<{ id: string; name: string }>;
  estimate: "NONE" | "DRAFT" | "WAITING" | "APPROVED" | "PARTIAL" | "DECLINED";
  promisedAt: Date | null;
};

function estimateFlag(est: { status: string; items: Array<{ decision: string }> } | undefined): BoardCard["estimate"] {
  if (!est) return "NONE";
  if (est.status === "DRAFT") return "DRAFT";
  if (est.status === "SENT") return "WAITING";
  const approved = est.items.filter((i) => i.decision === "APPROVED").length;
  if (approved === 0) return "DECLINED";
  return approved === est.items.length ? "APPROVED" : "PARTIAL";
}

export async function getBoard(user: AuthUser, filters: { mechanicId?: string; generation?: string } = {}): Promise<BoardCard[]> {
  assertCan(user, "wo.read");
  const rows = await db.workOrder.findMany({
    where: {
      status: { in: ACTIVE_WO_STATUSES },
      ...scopeFor(user),
      ...(filters.mechanicId ? { mechanics: { some: { userId: filters.mechanicId } } } : {}),
      ...(filters.generation ? { vehicle: { generation: filters.generation } } : {}),
    },
    orderBy: { statusAt: "asc" },
    take: 200,
    select: {
      id: true,
      code: true,
      status: true,
      statusAt: true,
      promisedAt: true,
      customer: { select: { name: true } },
      vehicle: { select: { plate: true, generation: true } },
      mechanics: { select: { user: { select: { id: true, name: true } } } },
      estimates: { orderBy: { round: "desc" }, take: 1, select: { status: true, items: { select: { decision: true } } } },
    },
  });
  return rows.map((r) => ({
    id: r.id,
    code: r.code,
    status: r.status,
    statusAt: r.statusAt,
    promisedAt: r.promisedAt,
    plate: r.vehicle.plate,
    generation: r.vehicle.generation,
    customerName: r.customer.name,
    mechanics: r.mechanics.map((m) => m.user),
    estimate: estimateFlag(r.estimates[0]),
  }));
}

/** Versi data untuk polling (SPEC 13): berubah kalau ada WO/event baru. */
export async function getBoardVersion(user: AuthUser): Promise<string> {
  assertCan(user, "wo.read");
  const [wo, ev] = await Promise.all([
    db.workOrder.aggregate({ where: scopeFor(user), _max: { updatedAt: true }, _count: true }),
    db.workOrderEvent.aggregate({ where: { workOrder: scopeFor(user) }, _max: { at: true } }),
  ]);
  return `${wo._count}:${wo._max.updatedAt?.getTime() ?? 0}:${ev._max.at?.getTime() ?? 0}`;
}

export async function getWoVersion(workOrderId: string): Promise<string> {
  const [wo, ev, est] = await Promise.all([
    db.workOrder.findUnique({ where: { id: workOrderId }, select: { updatedAt: true } }),
    db.workOrderEvent.aggregate({ where: { workOrderId }, _max: { at: true }, _count: true }),
    db.estimate.aggregate({ where: { workOrderId }, _max: { updatedAt: true } }),
  ]);
  return `${wo?.updatedAt.getTime() ?? 0}:${ev._count}:${ev._max.at?.getTime() ?? 0}:${est._max.updatedAt?.getTime() ?? 0}`;
}

export async function listMechanics() {
  return db.user.findMany({ where: { active: true, role: "MEKANIK" }, select: { id: true, name: true }, orderBy: { name: "asc" } });
}

const photoSelect = { id: true, key: true } as const;

async function photoKeys(ids: string[]) {
  if (ids.length === 0) return new Map<string, { full: string; thumb: string }>();
  const rows = await db.media.findMany({ where: { id: { in: ids }, confirmedAt: { not: null } }, select: photoSelect });
  return new Map(rows.map((r) => [r.id, { full: r.key, thumb: thumbKeyOf(r.key) }]));
}

export async function getWoDetail(user: AuthUser, id: string) {
  assertCan(user, "wo.read");
  const wo = await db.workOrder.findFirst({
    where: { id, ...scopeFor(user) },
    select: {
      id: true,
      code: true,
      token: true,
      status: true,
      statusAt: true,
      odometerIn: true,
      complaint: true,
      promisedAt: true,
      startedAt: true,
      readyAt: true,
      createdAt: true,
      customer: { select: { id: true, name: true, phone: true } },
      vehicle: { select: { id: true, plate: true, generation: true, year: true } },
      booking: { select: { code: true, serviceItemIds: true } },
      mechanics: { select: { user: { select: { id: true, name: true } } } },
      events: { orderBy: { at: "desc" }, take: 100, select: { id: true, at: true, type: true, fromStatus: true, toStatus: true, note: true, isPublic: true, actorId: true } },
      inspection: {
        select: {
          id: true,
          completedAt: true,
          items: { orderBy: { sortOrder: "asc" }, select: { id: true, group: true, label: true, status: true, note: true, measurement: true, mediaIds: true } },
        },
      },
      estimates: {
        orderBy: { round: "asc" },
        select: {
          id: true,
          round: true,
          status: true,
          sentAt: true,
          respondedAt: true,
          respondedVia: true,
          responderName: true,
          responseNote: true,
          items: {
            orderBy: { createdAt: "asc" },
            select: { id: true, kind: true, description: true, qty: true, unitPrice: true, priority: true, decision: true, productId: true, serviceItemId: true, inspectionItemId: true, proposedById: true },
          },
        },
      },
    },
  });
  if (!wo) return null;

  const showPrice = can(user.role, "price.read");
  const showContact = can(user.role, "customer.read");
  const photos = await photoKeys(wo.inspection?.items.flatMap((i) => i.mediaIds) ?? []);
  const actorIds = [...new Set(wo.events.map((e) => e.actorId).filter((x): x is string => !!x))];
  const actors = actorIds.length > 0 ? await db.user.findMany({ where: { id: { in: actorIds } }, select: { id: true, name: true } }) : [];
  const actorName = new Map(actors.map((a) => [a.id, a.name]));
  const reservations = await db.stockReservation.findMany({
    where: { refType: "WORKORDER", refId: wo.id, status: { in: ["ACTIVE", "COMMITTED"] } },
    select: { id: true, qty: true, status: true, product: { select: { name: true, sku: true } } },
  });

  return {
    ...wo,
    customer: { id: wo.customer.id, name: wo.customer.name, phone: showContact ? wo.customer.phone : null },
    mechanics: wo.mechanics.map((m) => m.user),
    events: wo.events.map((e) => ({ ...e, actorName: e.actorId ? (actorName.get(e.actorId) ?? null) : null })),
    inspection: wo.inspection
      ? {
          ...wo.inspection,
          summary: summarizeInspection(wo.inspection.items as Array<{ status: InspectionStatusKey }>),
          items: wo.inspection.items.map((i) => ({ ...i, photos: i.mediaIds.flatMap((m) => (photos.has(m) ? [{ id: m, ...photos.get(m)! }] : [])) })),
        }
      : null,
    estimates: wo.estimates.map((e) => {
      const items = e.items.map((i) => ({ ...i, unitPrice: showPrice ? i.unitPrice : null }));
      return { ...e, items, totals: showPrice ? estimateTotals(items) : null };
    }),
    reservations,
    showPrice,
  };
}
export type WoDetail = NonNullable<Awaited<ReturnType<typeof getWoDetail>>>;

/** Tugas mekanik: WO aktif yang ditugaskan, urut status. */
export async function listMyTasks(user: AuthUser) {
  assertCan(user, "wo.read");
  const order: WoStatus[] = ["IN_PROGRESS", "WAITING_PARTS", "INSPECTING", "QUEUED", "AWAITING_APPROVAL", "QC", "READY"];
  const rows = await db.workOrder.findMany({
    where: { status: { in: ACTIVE_WO_STATUSES }, mechanics: { some: { userId: user.id } } },
    select: { id: true, code: true, status: true, statusAt: true, complaint: true, vehicle: { select: { plate: true, generation: true } }, customer: { select: { name: true } } },
    take: 50,
  });
  return rows.sort((a, b) => order.indexOf(a.status) - order.indexOf(b.status) || a.statusAt.getTime() - b.statusAt.getTime());
}

/** Jumlah WO aktif per status untuk Hari Ini. */
export async function countActiveByStatus(user: AuthUser) {
  assertCan(user, "wo.read");
  const rows = await db.workOrder.groupBy({ by: ["status"], where: { status: { in: ACTIVE_WO_STATUSES }, ...scopeFor(user) }, _count: true });
  return new Map(rows.map((r) => [r.status as WoStatus, r._count]));
}

/** Pencarian WO untuk scan QR / command palette. */
export async function findWoIdByCode(user: AuthUser, code: string) {
  assertCan(user, "wo.read");
  const wo = await db.workOrder.findFirst({ where: { code: code.toUpperCase(), ...scopeFor(user) }, select: { id: true } });
  return wo?.id ?? null;
}

// ── Portal /s/ ──

export async function getWoByToken(token: string, now = new Date()) {
  if (!isTokenShape(token)) return null;
  const wo = await db.workOrder.findUnique({
    where: { token },
    select: {
      id: true,
      code: true,
      status: true,
      statusAt: true,
      tokenExpiresAt: true,
      promisedAt: true,
      odometerIn: true,
      complaint: true,
      createdAt: true,
      customer: { select: { name: true } },
      vehicle: { select: { plate: true, generation: true } },
      events: { where: { isPublic: true }, orderBy: { at: "desc" }, take: 50, select: { id: true, at: true, type: true, toStatus: true, note: true } },
      inspection: {
        select: {
          completedAt: true,
          items: { orderBy: { sortOrder: "asc" }, select: { id: true, group: true, label: true, status: true, note: true, measurement: true, mediaIds: true } },
        },
      },
      estimates: {
        where: { status: { in: ["SENT", "RESPONDED"] } },
        orderBy: { round: "asc" },
        select: {
          id: true,
          round: true,
          status: true,
          sentAt: true,
          respondedAt: true,
          responderName: true,
          items: { orderBy: { createdAt: "asc" }, select: { id: true, kind: true, description: true, qty: true, unitPrice: true, priority: true, decision: true, inspectionItemId: true } },
        },
      },
    },
  });
  if (!wo || isTokenExpired(wo.tokenExpiresAt, now)) return null;
  const photos = await photoKeys(wo.inspection?.items.flatMap((i) => i.mediaIds) ?? []);
  // Hanya tampilkan hasil inspeksi setelah pemeriksaan selesai atau estimasi dikirim.
  const showInspection = !!wo.inspection && (!!wo.inspection.completedAt || wo.estimates.length > 0);
  return {
    ...wo,
    customerFirstName: wo.customer.name.split(" ")[0] ?? "",
    inspection:
      showInspection && wo.inspection
        ? {
            summary: summarizeInspection(wo.inspection.items as Array<{ status: InspectionStatusKey }>),
            items: wo.inspection.items.map(({ mediaIds, ...i }) => ({ ...i, photos: mediaIds.flatMap((m) => (photos.has(m) ? [photos.get(m)!] : [])) })),
          }
        : null,
    estimates: wo.estimates.map((e) => ({ ...e, totals: estimateTotals(e.items) })),
  };
}
export type PortalWo = NonNullable<Awaited<ReturnType<typeof getWoByToken>>>;
