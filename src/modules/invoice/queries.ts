import { productPhotos } from "@/modules/catalog/photos";
import { db } from "@/lib/db";
import { assertCan, can, type AuthUser } from "@/lib/rbac";
import { isTokenExpired, isTokenShape } from "@/lib/token";
import { thumbKeyOf } from "@/modules/media/service";
import { remaining } from "./service";

// Query nota. Harga modal (🔒 unitCostSnapshot) hanya untuk peran cost.read.

export type InvoiceFilter = "semua" | "draf" | "piutang" | "lunas" | "batal";

export async function listInvoices(user: AuthUser, opts: { filter?: InvoiceFilter; q?: string } = {}) {
  assertCan(user, "invoice.read");
  const statusWhere =
    opts.filter === "draf"
      ? { status: "DRAFT" as const }
      : opts.filter === "piutang"
        ? { status: { in: ["UNPAID" as const, "PARTIAL" as const] } }
        : opts.filter === "lunas"
          ? { status: "PAID" as const }
          : opts.filter === "batal"
            ? { status: "VOID" as const }
            : {};
  const q = opts.q?.trim();
  const rows = await db.invoice.findMany({
    where: {
      ...statusWhere,
      ...(q
        ? {
            OR: [
              { code: { contains: q, mode: "insensitive" } },
              { customer: { name: { contains: q, mode: "insensitive" } } },
              { workOrder: { vehicle: { plate: { contains: q.replace(/\s/g, "").toUpperCase() } } } },
            ],
          }
        : {}),
    },
    orderBy: { createdAt: "desc" },
    take: 200,
    select: {
      id: true,
      code: true,
      source: true,
      status: true,
      total: true,
      paidTotal: true,
      issuedAt: true,
      createdAt: true,
      customer: { select: { name: true } },
      workOrder: { select: { code: true, vehicle: { select: { plate: true } } } },
      _count: { select: { payments: { where: { status: "PENDING_REVIEW" } } } },
    },
  });
  return rows.map(({ _count, ...r }) => ({ ...r, pendingProofs: _count.payments }));
}

export async function receivableSummary(user: AuthUser) {
  assertCan(user, "invoice.read");
  const agg = await db.invoice.aggregate({ where: { status: { in: ["UNPAID", "PARTIAL"] } }, _sum: { total: true, paidTotal: true }, _count: true });
  return { count: agg._count, amount: (agg._sum.total ?? 0) - (agg._sum.paidTotal ?? 0) };
}

export async function getInvoice(user: AuthUser, id: string) {
  assertCan(user, "invoice.read");
  const inv = await db.invoice.findUnique({
    where: { id },
    select: {
      id: true,
      code: true,
      source: true,
      status: true,
      subtotal: true,
      discount: true,
      pointsRedeemed: true,
      pointsValue: true,
      total: true,
      paidTotal: true,
      note: true,
      issuedAt: true,
      paidAt: true,
      voidedAt: true,
      voidReason: true,
      createdAt: true,
      customer: { select: { id: true, name: true, phone: true } },
      workOrder: { select: { id: true, code: true, token: true, status: true, odometerIn: true, pickedUpUnpaid: true, vehicle: { select: { plate: true, generation: true } } } },
      items: {
        orderBy: { sortOrder: "asc" },
        select: { id: true, kind: true, description: true, qty: true, unitPrice: true, discount: true, unitCostSnapshot: true, productId: true, serviceItemId: true },
      },
      payments: {
        orderBy: { createdAt: "asc" },
        select: {
          id: true,
          method: true,
          amount: true,
          status: true,
          submittedBy: true,
          payerName: true,
          createdAt: true,
          verifiedAt: true,
          rejectReason: true,
          proofMediaId: true,
          account: { select: { name: true } },
        },
      },
    },
  });
  if (!inv) return null;
  const showCost = can(user.role, "cost.read");
  const proofKeys = await proofKeyMap(inv.payments.flatMap((p) => (p.proofMediaId ? [p.proofMediaId] : [])));
  const pointBalance = inv.customer ? ((await db.pointEntry.aggregate({ where: { customerId: inv.customer.id }, _sum: { delta: true } }))._sum.delta ?? 0) : 0;
  return {
    ...inv,
    items: inv.items.map((i) => ({ ...i, unitCostSnapshot: showCost ? i.unitCostSnapshot : null })),
    payments: inv.payments.map((p) => ({ ...p, proof: p.proofMediaId ? (proofKeys.get(p.proofMediaId) ?? null) : null })),
    remaining: inv.status === "VOID" ? 0 : remaining(inv.total, inv.paidTotal),
    pointBalance,
    showCost,
  };
}
export type InvoiceDetail = NonNullable<Awaited<ReturnType<typeof getInvoice>>>;

export async function proofKeyMap(ids: string[]) {
  if (ids.length === 0) return new Map<string, { full: string; thumb: string }>();
  const rows = await db.media.findMany({ where: { id: { in: ids }, confirmedAt: { not: null } }, select: { id: true, key: true } });
  return new Map(rows.map((r) => [r.id, { full: r.key, thumb: thumbKeyOf(r.key) }]));
}

/** Nota aktif (bukan VOID) untuk WO tertentu, ringkas untuk detail WO. */
export async function getWoInvoice(user: AuthUser, workOrderId: string) {
  if (!can(user.role, "invoice.read")) return null;
  const inv = await db.invoice.findFirst({
    where: { workOrderId, status: { not: "VOID" } },
    select: { id: true, code: true, status: true, total: true, paidTotal: true, _count: { select: { payments: { where: { status: "REJECTED" } } } } },
  });
  if (!inv) return null;
  const { _count, ...rest } = inv;
  return { ...rest, hasRejected: _count.payments > 0 };
}

/** Antrean verifikasi bukti bayar. */
export async function listPendingProofs(user: AuthUser) {
  assertCan(user, "payment.write");
  const rows = await db.payment.findMany({
    where: { status: "PENDING_REVIEW" },
    orderBy: { createdAt: "asc" },
    take: 100,
    select: {
      id: true,
      method: true,
      amount: true,
      payerName: true,
      createdAt: true,
      proofMediaId: true,
      invoice: {
        select: { id: true, code: true, total: true, paidTotal: true, customer: { select: { name: true } }, workOrder: { select: { vehicle: { select: { plate: true } } } }, order: { select: { id: true, code: true } } },
      },
    },
  });
  const keys = await proofKeyMap(rows.flatMap((r) => (r.proofMediaId ? [r.proofMediaId] : [])));
  return rows.map((r) => ({ ...r, proof: r.proofMediaId ? (keys.get(r.proofMediaId) ?? null) : null }));
}

export async function countPendingProofs(user: AuthUser) {
  if (!can(user.role, "payment.write")) return 0;
  return db.payment.count({ where: { status: "PENDING_REVIEW" } });
}

export async function listCashAccounts(user: AuthUser) {
  assertCan(user, "payment.write");
  return db.cashAccount.findMany({ where: { active: true }, orderBy: { sortOrder: "asc" }, select: { id: true, name: true, kind: true } });
}

/** Nota untuk portal /s/: hanya nota terbit milik WO token ini. */
export async function getPortalInvoice(token: string, now = new Date()) {
  if (!isTokenShape(token)) return null;
  const wo = await db.workOrder.findUnique({ where: { token }, select: { id: true, tokenExpiresAt: true } });
  if (!wo || isTokenExpired(wo.tokenExpiresAt, now)) return null;
  const inv = await db.invoice.findFirst({
    where: { workOrderId: wo.id, status: { in: ["UNPAID", "PARTIAL", "PAID"] } },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      code: true,
      status: true,
      subtotal: true,
      discount: true,
      pointsValue: true,
      total: true,
      paidTotal: true,
      issuedAt: true,
      items: { orderBy: { sortOrder: "asc" }, select: { id: true, kind: true, description: true, qty: true, unitPrice: true, discount: true } },
      payments: { orderBy: { createdAt: "asc" }, select: { id: true, method: true, amount: true, status: true, createdAt: true, rejectReason: true } },
    },
  });
  if (!inv) return null;
  const pendingAmount = inv.payments.filter((p) => p.status === "PENDING_REVIEW").reduce((s, p) => s + p.amount, 0);
  return { ...inv, remaining: remaining(inv.total, inv.paidTotal), pendingAmount };
}
export type PortalInvoice = NonNullable<Awaited<ReturnType<typeof getPortalInvoice>>>;

/** Data cetak nota, sama untuk admin dan portal. Tidak pernah memuat harga modal. */
async function loadPrint(where: { id: string }) {
  return db.invoice.findUnique({
    where,
    select: {
      code: true,
      status: true,
      subtotal: true,
      discount: true,
      pointsValue: true,
      total: true,
      paidTotal: true,
      issuedAt: true,
      createdAt: true,
      note: true,
      customer: { select: { name: true, phone: true } },
      workOrder: { select: { code: true, token: true, odometerIn: true, vehicle: { select: { plate: true } } } },
      items: { orderBy: { sortOrder: "asc" }, select: { id: true, description: true, qty: true, unitPrice: true, discount: true } },
      payments: { where: { status: "ACCEPTED" }, orderBy: { createdAt: "asc" }, select: { id: true, method: true, amount: true, verifiedAt: true, createdAt: true } },
    },
  });
}
export type InvoicePrintData = NonNullable<Awaited<ReturnType<typeof loadPrint>>>;

export async function getInvoicePrint(user: AuthUser, id: string) {
  assertCan(user, "invoice.read");
  return loadPrint({ id });
}

export async function getPortalInvoicePrint(token: string) {
  const inv = await getPortalInvoice(token);
  return inv ? loadPrint({ id: inv.id }) : null;
}

export type CounterItem = { kind: "LABOR" | "PART"; id: string; name: string; code: string; barcode: string | null; price: number; available: number | null; thumb?: string | null };

/** Item kasir: jasa + produk aktif, dengan stok tersedia (stok fisik dikurangi reservasi). */
export async function listCounterItems(user: AuthUser): Promise<CounterItem[]> {
  assertCan(user, "counter.sell");
  const [services, products, reserved] = await Promise.all([
    db.serviceItem.findMany({ where: { active: true }, orderBy: [{ sortOrder: "asc" }, { name: "asc" }], take: 300, select: { id: true, name: true, category: true, price: true } }),
    db.product.findMany({ where: { active: true }, orderBy: { name: "asc" }, take: 2000, select: { id: true, name: true, sku: true, barcode: true, price: true, onHand: true, mediaIds: true, imageUrl: true } }),
    db.stockReservation.groupBy({ by: ["productId"], where: { status: "ACTIVE" }, _sum: { qty: true } }),
  ]);
  const res = new Map(reserved.map((r) => [r.productId, r._sum.qty ?? 0]));
  const photos = await productPhotos(db, products);
  return [
    ...products.map((p) => ({
      kind: "PART" as const,
      id: p.id,
      name: p.name,
      code: p.sku,
      barcode: p.barcode,
      price: p.price,
      available: Math.max(0, p.onHand - (res.get(p.id) ?? 0)),
      thumb: photos.get(p.id)?.thumb ?? null,
    })),
    ...services.map((s) => ({ kind: "LABOR" as const, id: s.id, name: s.name, code: s.category, barcode: null, price: s.price, available: null })),
  ];
}
