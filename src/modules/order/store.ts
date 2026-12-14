import type { Tx } from "@/lib/db";
import { UserFacingError } from "@/lib/errors";
import { release, reserve } from "@/lib/stock";
import { createDraft, issueDraft, recalcDraft, voidInvoiceTx } from "@/modules/invoice/store";
import { paymentDeadline } from "./service";

// Logika pesanan yang menyentuh DB. Dipakai checkout publik, admin pesanan, dan cron.

export async function lockOrder(tx: Tx, id: string) {
  await tx.$queryRaw`SELECT id FROM "order" WHERE id = ${id} FOR UPDATE`;
  const order = await tx.order.findUnique({
    where: { id },
    select: { id: true, code: true, status: true, fulfillment: true, customerId: true, shippingCost: true, itemsTotal: true, invoiceId: true, courier: true, courierService: true, expiresAt: true },
  });
  if (!order) throw new UserFacingError("Pesanan tidak ditemukan.");
  return order;
}

/**
 * Nota pesanan (source ORDER) dibuat begitu total diketahui: barang + baris ongkir.
 * Nota langsung terbit (UNPAID); stok tidak disentuh di sini karena sudah direservasi saat checkout
 * dan baru dikomit saat lunas (invoice/store settleOrder).
 */
export async function ensureOrderInvoice(tx: Tx, orderId: string, actorId: string | null, now: Date) {
  const order = await lockOrder(tx, orderId);
  if (order.shippingCost === null) return null;
  if (order.invoiceId) {
    const existing = await tx.invoice.findUnique({ where: { id: order.invoiceId }, select: { id: true, status: true } });
    if (existing && existing.status !== "VOID") return existing.id;
  }
  const draft = await createDraft(tx, { source: "ORDER", customerId: order.customerId, actorId, now });
  const items = await tx.orderItem.findMany({ where: { orderId }, orderBy: { id: "asc" }, select: { productId: true, nameSnapshot: true, qty: true, unitPrice: true } });
  await tx.invoiceItem.createMany({
    data: [
      ...items.map((i, idx) => ({ invoiceId: draft.id, kind: "PART" as const, productId: i.productId, description: i.nameSnapshot, qty: i.qty, unitPrice: i.unitPrice, sortOrder: idx })),
      ...(order.shippingCost > 0
        ? [
            {
              invoiceId: draft.id,
              kind: "SHIPPING" as const,
              description: `Ongkir${order.courier ? ` ${[order.courier, order.courierService].filter(Boolean).join(" ").toUpperCase()}` : ""}`,
              qty: 1,
              unitPrice: order.shippingCost,
              sortOrder: items.length,
            },
          ]
        : []),
    ],
  });
  await recalcDraft(tx, draft.id, "OWNER");
  await issueDraft(tx, draft.id, { id: actorId, role: "OWNER" }, now);
  await tx.order.update({ where: { id: orderId }, data: { invoiceId: draft.id } });
  return draft.id;
}

/** Isi/ubah ongkir: batas bayar dihitung ulang 24 jam (DECISIONS D25), nota lama tanpa pembayaran diganti. */
export async function setShipping(tx: Tx, input: { orderId: string; cost: number; courier: string | null; service: string | null; actorId: string; now: Date }) {
  const order = await lockOrder(tx, input.orderId);
  if (order.status !== "AWAITING_PAYMENT") throw new UserFacingError("Ongkir hanya bisa diubah selama pesanan menunggu pembayaran.");
  if (order.fulfillment !== "SHIP") throw new UserFacingError("Pesanan ambil di bengkel tidak memakai ongkir.");
  if (order.invoiceId) {
    const inv = await tx.invoice.findUniqueOrThrow({ where: { id: order.invoiceId }, select: { status: true, paidTotal: true, _count: { select: { payments: { where: { status: "PENDING_REVIEW" } } } } } });
    if (inv.paidTotal > 0 || inv._count.payments > 0) throw new UserFacingError("Sudah ada pembayaran untuk pesanan ini. Ongkir tidak bisa diubah.");
    if (inv.status !== "VOID") await voidInvoiceTx(tx, { invoiceId: order.invoiceId, reason: "Ongkir diubah", returnStock: false, actorId: input.actorId, now: input.now });
  }
  const expiresAt = paymentDeadline(input.now);
  await tx.order.update({ where: { id: order.id }, data: { shippingCost: input.cost, courier: input.courier, courierService: input.service, expiresAt, invoiceId: null } });
  await renewReservations(tx, order.id, expiresAt, input.now);
  return ensureOrderInvoice(tx, order.id, input.actorId, input.now);
}

/**
 * Perpanjang reservasi pesanan. Kalau ada yang sudah lewat batas (stoknya mungkin sudah dipakai orang lain),
 * reservasi dilepas lalu dipesan ulang lewat reserve() yang mengecek stok tersedia.
 */
export async function renewReservations(tx: Tx, orderId: string, expiresAt: Date | null, now: Date) {
  const stale = await tx.stockReservation.count({ where: { refType: "ORDER", refId: orderId, status: "ACTIVE", expiresAt: { lte: now } } });
  if (stale === 0) {
    await tx.stockReservation.updateMany({ where: { refType: "ORDER", refId: orderId, status: "ACTIVE" }, data: { expiresAt } });
    return;
  }
  const items = await tx.orderItem.findMany({ where: { orderId }, select: { productId: true, qty: true } });
  await release(tx, "ORDER", orderId);
  await reserve(tx, { items, refType: "ORDER", refId: orderId, expiresAt }, now);
}
