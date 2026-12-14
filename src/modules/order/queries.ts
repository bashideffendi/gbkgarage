import { db } from "@/lib/db";
import { isTokenShape } from "@/lib/token";
import { proofKeyMap } from "@/modules/invoice/queries";
import { effectiveOrderStatus, isOrderLinkActive } from "./service";
import type { OrderStatusKey } from "@/lib/labels";

export type PublicOrder = {
  token: string;
  code: string;
  courier: string | null;
  courierService: string | null;
  rejectReason: string | null;
  shippedAt: Date | null;
  /** Nota pesanan: muncul begitu total (barang + ongkir) diketahui. */
  invoice: { id: string; code: string; status: string; total: number; paidTotal: number; pendingProof: boolean } | null;
  status: OrderStatusKey;
  fulfillment: "SHIP" | "PICKUP";
  customerName: string;
  address: { recipient: string; address: string; city: string; postalCode: string | null } | null;
  itemsTotal: number;
  shippingCost: number | null;
  weightGram: number;
  expiresAt: Date;
  trackingNumber: string | null;
  createdAt: Date;
  notes: string | null;
  items: Array<{ name: string; qty: number; unitPrice: number; imageUrl: string | null; slug: string }>;
};

/** Pesanan untuk halaman /o/[token]. Token salah bentuk, tidak ada, atau kedaluwarsa → null. */
export async function getOrderByToken(token: string, now = new Date()): Promise<PublicOrder | null> {
  if (!isTokenShape(token)) return null;
  const order = await db.order.findUnique({
    where: { token },
    select: {
      code: true,
      courier: true,
      courierService: true,
      rejectReason: true,
      shippedAt: true,
      invoice: { select: { id: true, code: true, status: true, total: true, paidTotal: true, _count: { select: { payments: { where: { status: "PENDING_REVIEW" } } } } } },
      status: true,
      fulfillment: true,
      address: true,
      itemsTotal: true,
      shippingCost: true,
      weightGram: true,
      expiresAt: true,
      trackingNumber: true,
      closedAt: true,
      createdAt: true,
      notes: true,
      customer: { select: { name: true } },
      items: {
        orderBy: { id: "asc" },
        take: 50,
        select: { nameSnapshot: true, qty: true, unitPrice: true, product: { select: { imageUrl: true, slug: true } } },
      },
    },
  });
  if (!order || !isOrderLinkActive(order, now)) return null;
  const address = order.address as PublicOrder["address"];
  const inv = order.invoice && order.invoice.status !== "VOID" ? order.invoice : null;
  return {
    token,
    code: order.code,
    courier: order.courier,
    courierService: order.courierService,
    rejectReason: order.rejectReason,
    shippedAt: order.shippedAt,
    invoice: inv ? { id: inv.id, code: inv.code, status: inv.status, total: inv.total, paidTotal: inv.paidTotal, pendingProof: inv._count.payments > 0 } : null,
    status: effectiveOrderStatus(order.status, order.expiresAt, now),
    fulfillment: order.fulfillment,
    customerName: order.customer.name,
    address: order.fulfillment === "SHIP" ? address : null,
    itemsTotal: order.itemsTotal,
    shippingCost: order.shippingCost,
    weightGram: order.weightGram,
    expiresAt: order.expiresAt,
    trackingNumber: order.trackingNumber,
    createdAt: order.createdAt,
    notes: order.notes,
    items: order.items.map((i) => ({
      name: i.nameSnapshot,
      qty: i.qty,
      unitPrice: i.unitPrice,
      imageUrl: i.product.imageUrl,
      slug: i.product.slug,
    })),
  };
}


// ── Admin ──

export type OrderFilter = "aksi" | "bayar" | "proses" | "selesai" | "semua";

/** Pesanan yang perlu tindakan tim: ongkir belum diisi, bukti bayar diperiksa, dikemas, siap diambil. */
const NEEDS_ACTION = {
  OR: [
    { status: "AWAITING_PAYMENT" as const, shippingCost: null },
    { status: { in: ["PAYMENT_REVIEW" as const, "PROCESSING" as const] } },
  ],
};

const FILTER_WHERE: Record<OrderFilter, object> = {
  aksi: NEEDS_ACTION,
  bayar: { status: { in: ["AWAITING_PAYMENT", "PAYMENT_REVIEW"] } },
  proses: { status: { in: ["PROCESSING", "SHIPPED", "READY_FOR_PICKUP"] } },
  selesai: { status: { in: ["COMPLETED", "CANCELLED", "EXPIRED"] } },
  semua: {},
};

export async function listOrders(opts: { filter: OrderFilter; q?: string }, now = new Date()) {
  const q = opts.q?.trim();
  const rows = await db.order.findMany({
    where: {
      ...FILTER_WHERE[opts.filter],
      ...(q
        ? { OR: [{ code: { contains: q, mode: "insensitive" as const } }, { customer: { name: { contains: q, mode: "insensitive" as const } } }, { trackingNumber: { contains: q.toUpperCase() } }] }
        : {}),
    },
    orderBy: { createdAt: "desc" },
    take: 100,
    select: {
      id: true,
      code: true,
      status: true,
      fulfillment: true,
      itemsTotal: true,
      shippingCost: true,
      expiresAt: true,
      createdAt: true,
      customer: { select: { name: true } },
      _count: { select: { items: true } },
    },
  });
  return rows.map((r) => ({ ...r, status: effectiveOrderStatus(r.status, r.expiresAt, now) }));
}

export async function countOrdersNeedingAction(): Promise<number> {
  return db.order.count({ where: NEEDS_ACTION });
}

export async function getAdminOrder(id: string, now = new Date()) {
  const order = await db.order.findUnique({
    where: { id },
    select: {
      id: true,
      code: true,
      token: true,
      status: true,
      fulfillment: true,
      address: true,
      courier: true,
      courierService: true,
      weightGram: true,
      itemsTotal: true,
      shippingCost: true,
      expiresAt: true,
      trackingNumber: true,
      shippedAt: true,
      closedAt: true,
      notes: true,
      rejectReason: true,
      createdAt: true,
      customer: { select: { id: true, name: true, phone: true } },
      items: { orderBy: { id: "asc" }, select: { id: true, nameSnapshot: true, qty: true, unitPrice: true, product: { select: { sku: true, onHand: true } } } },
      invoice: {
        select: {
          id: true,
          code: true,
          status: true,
          total: true,
          paidTotal: true,
          payments: { orderBy: { createdAt: "desc" }, select: { id: true, amount: true, method: true, status: true, rejectReason: true, payerName: true, proofMediaId: true, createdAt: true } },
        },
      },
    },
  });
  if (!order) return null;
  const reservations = await db.stockReservation.findMany({
    where: { refType: "ORDER", refId: order.id },
    select: { productId: true, qty: true, status: true, expiresAt: true },
  });
  const keys = await proofKeyMap((order.invoice?.payments ?? []).flatMap((p) => (p.proofMediaId ? [p.proofMediaId] : [])));
  return {
    ...order,
    payments: (order.invoice?.payments ?? []).map((p) => ({ ...p, proof: p.proofMediaId ? (keys.get(p.proofMediaId) ?? null) : null })),
    status: effectiveOrderStatus(order.status, order.expiresAt, now),
    address: order.address as PublicOrder["address"],
    reservedActive: reservations.filter((r) => r.status === "ACTIVE").reduce((s, r) => s + r.qty, 0),
  };
}
export type AdminOrder = NonNullable<Awaited<ReturnType<typeof getAdminOrder>>>;
