import { productPhotos } from "@/modules/catalog/photos";
import { db } from "@/lib/db";
import { assertCan, can, type AuthUser } from "@/lib/rbac";
import { getAvailable } from "@/lib/stock";
import { opnameProgress, stockLevel } from "./service";

// Query inventaris. Harga modal (unitCost, costAvg) hanya keluar untuk peran dengan cost.read / purchase.manage.

export async function listSuppliers(user: AuthUser, opts: { activeOnly?: boolean } = {}) {
  assertCan(user, "purchase.manage");
  const rows = await db.supplier.findMany({
    where: opts.activeOnly ? { active: true } : {},
    orderBy: [{ active: "desc" }, { name: "asc" }],
    select: { id: true, name: true, phone: true, address: true, notes: true, active: true, _count: { select: { purchases: true } } },
  });
  const totals = await db.purchase.groupBy({ by: ["supplierId"], _sum: { total: true }, _max: { date: true } });
  const map = new Map(totals.map((t) => [t.supplierId, t]));
  return rows.map((r) => ({ ...r, totalPurchased: map.get(r.id)?._sum.total ?? 0, lastPurchase: map.get(r.id)?._max.date ?? null }));
}

export async function listPurchases(user: AuthUser, opts: { q?: string; unpaid?: boolean } = {}) {
  assertCan(user, "purchase.manage");
  const q = opts.q?.trim();
  return db.purchase.findMany({
    where: {
      ...(opts.unpaid ? { paidAt: null } : {}),
      ...(q ? { OR: [{ code: { contains: q, mode: "insensitive" } }, { supplier: { name: { contains: q, mode: "insensitive" } } }] } : {}),
    },
    orderBy: [{ date: "desc" }, { createdAt: "desc" }],
    take: 100,
    select: { id: true, code: true, date: true, total: true, paidAt: true, supplier: { select: { name: true } }, account: { select: { name: true } }, _count: { select: { items: true } } },
  });
}

export async function purchaseSummary(user: AuthUser, now = new Date()) {
  assertCan(user, "purchase.manage");
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const [unpaid, month] = await Promise.all([
    db.purchase.aggregate({ where: { paidAt: null }, _sum: { total: true }, _count: true }),
    db.purchase.aggregate({ where: { date: { gte: monthStart } }, _sum: { total: true } }),
  ]);
  return { unpaidCount: unpaid._count, unpaidTotal: unpaid._sum.total ?? 0, monthTotal: month._sum.total ?? 0 };
}

export async function getPurchase(user: AuthUser, id: string) {
  assertCan(user, "purchase.manage");
  return db.purchase.findUnique({
    where: { id },
    select: {
      id: true,
      code: true,
      date: true,
      total: true,
      paidAt: true,
      note: true,
      createdAt: true,
      supplier: { select: { id: true, name: true, phone: true } },
      account: { select: { name: true } },
      items: { orderBy: { id: "asc" }, select: { id: true, qty: true, unitCost: true, product: { select: { id: true, sku: true, name: true, unit: true } } } },
    },
  });
}

/** Pilihan produk untuk form pembelian (OWNER): termasuk harga modal sekarang. */
export async function listPurchaseProducts(user: AuthUser) {
  assertCan(user, "purchase.manage");
  return db.product.findMany({
    where: { active: true },
    orderBy: { name: "asc" },
    select: { id: true, sku: true, barcode: true, name: true, unit: true, onHand: true, costAvg: true, minStock: true },
  });
}
export type PurchaseProduct = Awaited<ReturnType<typeof listPurchaseProducts>>[number];

/** Ringkasan stok: part menipis/habis (tersedia ≤ minimum) dan reservasi aktif. */
export async function stockOverview(user: AuthUser, now = new Date()) {
  assertCan(user, "stock.read");
  const products = await db.product.findMany({
    where: { active: true },
    orderBy: { name: "asc" },
    select: { id: true, sku: true, name: true, unit: true, onHand: true, minStock: true, mediaIds: true, imageUrl: true },
  });
  const photos = await productPhotos(db, products);
  const available = await getAvailable(
    db,
    products.map((p) => p.id),
    now,
  );
  const withLevel = products.map((row) => {
    const { mediaIds, imageUrl, ...p } = row;
    void mediaIds;
    void imageUrl;
    const avail = available.get(p.id) ?? p.onHand;
    return { ...p, photo: photos.get(p.id) ?? null, available: avail, reserved: p.onHand - avail, level: stockLevel(avail, p.minStock) };
  });
  const reservations = await db.stockReservation.findMany({
    where: { status: "ACTIVE", OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] },
    orderBy: { createdAt: "desc" },
    take: 100,
    select: { id: true, qty: true, refType: true, refId: true, expiresAt: true, createdAt: true, product: { select: { sku: true, name: true } } },
  });
  const orderIds = reservations.filter((r) => r.refType === "ORDER").map((r) => r.refId);
  const woIds = reservations.filter((r) => r.refType === "WORKORDER").map((r) => r.refId);
  const [orders, wos] = await Promise.all([
    db.order.findMany({ where: { id: { in: orderIds } }, select: { id: true, code: true } }),
    db.workOrder.findMany({ where: { id: { in: woIds } }, select: { id: true, code: true } }),
  ]);
  const label = new Map<string, { code: string; href: string }>([
    ...orders.map((o): [string, { code: string; href: string }] => [o.id, { code: o.code, href: `/admin/pesanan/${o.id}` }]),
    ...wos.map((w): [string, { code: string; href: string }] => [w.id, { code: w.code, href: `/admin/wo/${w.id}` }]),
  ]);
  return {
    low: withLevel.filter((p) => p.level !== "OK").sort((a, b) => a.available - b.available),
    totalProducts: products.length,
    totalUnits: products.reduce((s, p) => s + p.onHand, 0),
    reservations: reservations.map((r) => ({ ...r, ref: label.get(r.refId) ?? null })),
  };
}

export async function listMovements(user: AuthUser, opts: { q?: string; type?: string } = {}) {
  assertCan(user, "stock.read");
  const q = opts.q?.trim();
  const showCost = can(user.role, "cost.read");
  const rows = await db.stockMovement.findMany({
    where: {
      ...(q ? { product: { OR: [{ name: { contains: q, mode: "insensitive" } }, { sku: { contains: q, mode: "insensitive" } }] } } : {}),
      ...(opts.type ? { type: opts.type as never } : {}),
    },
    orderBy: { at: "desc" },
    take: 150,
    select: { id: true, at: true, type: true, qty: true, unitCost: true, refType: true, refId: true, note: true, actorId: true, product: { select: { id: true, sku: true, name: true } } },
  });
  const actorIds = [...new Set(rows.flatMap((r) => (r.actorId ? [r.actorId] : [])))];
  const users = await db.user.findMany({ where: { id: { in: actorIds } }, select: { id: true, name: true } });
  const names = new Map(users.map((u) => [u.id, u.name]));
  // Harga modal per mutasi dibuang di server untuk peran selain OWNER (CLAUDE.md aturan 6).
  return rows.map(({ unitCost, actorId, ...r }) => ({ ...r, unitCost: showCost ? unitCost : null, actor: actorId ? (names.get(actorId) ?? null) : null }));
}

export async function listOpnames(user: AuthUser) {
  assertCan(user, "stock.opname");
  const rows = await db.stockOpname.findMany({
    orderBy: { startedAt: "desc" },
    take: 30,
    select: { id: true, code: true, status: true, note: true, startedAt: true, submittedAt: true, finishedAt: true, items: { select: { productId: true, systemQty: true, countedQty: true } } },
  });
  return rows.map(({ items, ...r }) => ({ ...r, progress: opnameProgress(items) }));
}

/**
 * Detail opname. Selama dihitung (OPEN), stok sistem disembunyikan dari penghitung supaya hitungan tidak ikut-ikutan
 * angka sistem (blind count). OWNER melihat stok sistem dan selisih setelah diajukan.
 */
export async function getOpname(user: AuthUser, id: string) {
  assertCan(user, "stock.opname");
  const o = await db.stockOpname.findUnique({
    where: { id },
    select: {
      id: true,
      code: true,
      status: true,
      note: true,
      startedAt: true,
      submittedAt: true,
      finishedAt: true,
      actorId: true,
      approvedById: true,
      items: {
        orderBy: { product: { name: "asc" } },
        select: { id: true, systemQty: true, countedQty: true, countedAt: true, product: { select: { id: true, sku: true, barcode: true, name: true, unit: true } } },
      },
    },
  });
  if (!o) return null;
  const showSystem = can(user.role, "opname.approve") || o.status !== "OPEN";
  const progress = opnameProgress(o.items.map((i) => ({ productId: i.product.id, systemQty: i.systemQty, countedQty: i.countedQty })));
  return {
    ...o,
    showSystem,
    progress,
    items: o.items.map((i) => ({ ...i, systemQty: showSystem ? i.systemQty : null, diff: showSystem && i.countedQty !== null ? i.countedQty - i.systemQty : null })),
  };
}
export type OpnameDetail = NonNullable<Awaited<ReturnType<typeof getOpname>>>;
