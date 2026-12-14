import { addWoEvent } from "@/modules/workorder/store";
import type { Tx } from "@/lib/db";
import { nextDocNumber } from "@/lib/doc-number";
import { UserFacingError } from "@/lib/errors";
import type { Role } from "@/lib/rbac";
import { adjustStock, commitReservations } from "@/lib/stock";
import { pointsEarned } from "@/modules/loyalty/service";
import { checkDiscountLimit, computeTotals, deriveStatus, stockDelta, type PaymentMethod } from "./service";

// Logika nota yang menyentuh DB. Dipakai aksi admin, kasir, dan portal. Semua di dalam transaksi pemanggil.

export async function lockInvoice(tx: Tx, id: string) {
  await tx.$queryRaw`SELECT id FROM invoice WHERE id = ${id} FOR UPDATE`;
  const inv = await tx.invoice.findUnique({
    where: { id },
    select: { id: true, code: true, status: true, source: true, workOrderId: true, customerId: true, total: true, paidTotal: true, discount: true, pointsRedeemed: true },
  });
  if (!inv) throw new UserFacingError("Nota tidak ditemukan.");
  return inv;
}

export async function lockDraft(tx: Tx, id: string) {
  const inv = await lockInvoice(tx, id);
  if (inv.status !== "DRAFT") throw new UserFacingError("Nota sudah diterbitkan dan tidak bisa diubah. Batalkan (void) lalu buat nota baru.");
  return inv;
}

export async function pointBalance(tx: Tx, customerId: string): Promise<number> {
  const agg = await tx.pointEntry.aggregate({ where: { customerId }, _sum: { delta: true } });
  return agg._sum.delta ?? 0;
}

/** Hitung ulang total draf dari item. Gagal kalau aturan diskon/poin dilanggar. */
export async function recalcDraft(tx: Tx, invoiceId: string, role: Role, patch?: { discount?: number; pointsRedeemed?: number }) {
  const inv = await tx.invoice.findUniqueOrThrow({ where: { id: invoiceId }, select: { discount: true, pointsRedeemed: true, customerId: true } });
  const items = await tx.invoiceItem.findMany({ where: { invoiceId }, select: { qty: true, unitPrice: true, discount: true } });
  const discount = patch?.discount ?? inv.discount;
  const pointsRedeemed = patch?.pointsRedeemed ?? inv.pointsRedeemed;
  if (pointsRedeemed > 0 && !inv.customerId) throw new UserFacingError("Pilih pelanggan dulu untuk menukar poin.");
  const balance = inv.customerId ? await pointBalance(tx, inv.customerId) : 0;
  const result = computeTotals({ items, discount, pointsRedeemed }, undefined, balance);
  if (!result.ok) throw new UserFacingError(result.reason);
  const limit = checkDiscountLimit(role, items, discount);
  if (!limit.ok) throw new UserFacingError(limit.reason);
  await tx.invoice.update({ where: { id: invoiceId }, data: result.totals });
  return result.totals;
}

/**
 * Terbitkan nota: nomor tetap, snapshot harga modal, stok keluar, poin ditukar.
 * - Kasir: semua part keluar sekarang (SALE).
 * - WO: part sudah keluar saat Siap diambil; hanya selisihnya yang dikeluarkan/dikembalikan.
 */
export async function issueDraft(tx: Tx, invoiceId: string, actor: { id: string | null; role: Role }, now: Date) {
  const inv = await lockDraft(tx, invoiceId);
  const items = await tx.invoiceItem.findMany({ where: { invoiceId }, select: { id: true, kind: true, productId: true, qty: true } });
  if (items.length === 0) throw new UserFacingError("Nota masih kosong. Tambahkan jasa atau part.");
  if (inv.source === "WORKORDER") {
    const wo = await tx.workOrder.findUnique({ where: { id: inv.workOrderId ?? "" }, select: { status: true } });
    if (!wo || (wo.status !== "READY" && wo.status !== "DONE")) throw new UserFacingError("Nota WO diterbitkan setelah mobil Siap diambil.");
  }
  const totals = await recalcDraft(tx, invoiceId, actor.role);

  // Snapshot harga modal (SPEC 6.6) saat terbit, bukan saat draf.
  const productIds = [...new Set(items.flatMap((i) => (i.productId ? [i.productId] : [])))];
  const costs = new Map((await tx.product.findMany({ where: { id: { in: productIds } }, select: { id: true, costAvg: true } })).map((p) => [p.id, p.costAvg]));
  for (const i of items) await tx.invoiceItem.update({ where: { id: i.id }, data: { unitCostSnapshot: i.productId ? (costs.get(i.productId) ?? 0) : 0 } });

  const partQty = new Map<string, number>();
  for (const i of items) if (i.kind === "PART" && i.productId) partQty.set(i.productId, (partQty.get(i.productId) ?? 0) + i.qty);

  if (inv.source === "COUNTER") {
    for (const [productId, qty] of [...partQty.entries()].sort()) {
      await adjustStock(tx, { productId, qty: -qty, type: "SALE", refType: "INVOICE", refId: invoiceId, actorId: actor.id, note: inv.code });
    }
  } else if (inv.source === "WORKORDER" && inv.workOrderId) {
    const moved = await tx.stockMovement.groupBy({
      by: ["productId"],
      where: { refId: inv.workOrderId, refType: "WORKORDER" },
      _sum: { qty: true },
    });
    const committed = new Map(moved.map((m) => [m.productId, -(m._sum.qty ?? 0)]));
    for (const [productId, d] of [...stockDelta(partQty, committed).entries()].sort()) {
      await adjustStock(tx, {
        productId,
        qty: -d,
        type: d > 0 ? "WORKORDER" : "RETURN",
        refType: "WORKORDER",
        refId: inv.workOrderId,
        actorId: actor.id,
        note: `${inv.code}: ${d > 0 ? "part tambahan di nota" : "part tidak jadi dipakai"}`,
      });
    }
  }

  if (totals.pointsRedeemed > 0 && inv.customerId) {
    await tx.pointEntry.create({ data: { customerId: inv.customerId, delta: -totals.pointsRedeemed, reason: "REDEEM", invoiceId, at: now } });
  }
  const status = deriveStatus({ issued: true, voided: false, total: totals.total, paidTotal: 0 });
  await tx.invoice.update({ where: { id: invoiceId }, data: { status, issuedAt: now, paidAt: status === "PAID" ? now : null } });
  if (status === "PAID") await awardPoints(tx, invoiceId, now);
  return { code: inv.code, total: totals.total, status };
}

async function awardPoints(tx: Tx, invoiceId: string, now: Date) {
  const inv = await tx.invoice.findUniqueOrThrow({ where: { id: invoiceId }, select: { customerId: true, total: true } });
  if (!inv.customerId) return;
  // Ongkir tidak dihitung untuk poin (SPEC 6.8).
  const shipping = await tx.invoiceItem.aggregate({ where: { invoiceId, kind: "SHIPPING" }, _sum: { unitPrice: true } });
  const earned = pointsEarned(inv.total - (shipping._sum.unitPrice ?? 0));
  if (earned > 0) await tx.pointEntry.create({ data: { customerId: inv.customerId, delta: earned, reason: "EARN", invoiceId, at: now } });
}

/** Akun kas bawaan per metode: tunai → akun CASH, transfer/QRIS → rekening BANK (T6). */
export async function defaultAccountId(tx: Tx, method: PaymentMethod): Promise<string> {
  const acc = await tx.cashAccount.findFirst({ where: { active: true, kind: method === "CASH" ? "CASH" : "BANK" }, orderBy: { sortOrder: "asc" }, select: { id: true } });
  if (!acc) throw new UserFacingError(`Belum ada akun ${method === "CASH" ? "kas tunai" : "bank"} aktif. Tambahkan di Keuangan.`);
  return acc.id;
}

export async function resolveAccount(tx: Tx, method: PaymentMethod, accountId?: string | null): Promise<string> {
  if (!accountId) return defaultAccountId(tx, method);
  const acc = await tx.cashAccount.findUnique({ where: { id: accountId }, select: { id: true, active: true } });
  if (!acc?.active) throw new UserFacingError("Akun kas tidak ditemukan.");
  return acc.id;
}

/**
 * Pembayaran diterima: kas masuk, paidTotal & status nota diperbarui, poin diberikan saat lunas.
 * Pemanggil sudah mengunci nota dan memeriksa jumlah.
 */
export async function acceptPayment(tx: Tx, input: { paymentId: string; invoiceId: string; amount: number; accountId: string; actorId: string | null; code: string; now: Date }) {
  await tx.cashEntry.create({
    data: { accountId: input.accountId, date: input.now, direction: "IN", amount: input.amount, kind: "PAYMENT", refId: input.paymentId, note: input.code, actorId: input.actorId },
  });
  const inv = await tx.invoice.update({ where: { id: input.invoiceId }, data: { paidTotal: { increment: input.amount } }, select: { total: true, paidTotal: true } });
  const status = deriveStatus({ issued: true, voided: false, total: inv.total, paidTotal: inv.paidTotal });
  await tx.invoice.update({ where: { id: input.invoiceId }, data: { status, paidAt: status === "PAID" ? input.now : null } });
  if (status === "PAID") {
    await awardPoints(tx, input.invoiceId, input.now);
    await settleOrder(tx, input.invoiceId, input.actorId, input.now);
  }
  return status;
}

/** Pesanan toko lunas → stok dikomit (barang keluar) dan status Dikemas (SPEC 6.5, 6.7). */
async function settleOrder(tx: Tx, invoiceId: string, actorId: string | null, now: Date) {
  const order = await tx.order.findUnique({ where: { invoiceId }, select: { id: true, code: true, status: true } });
  if (!order || (order.status !== "AWAITING_PAYMENT" && order.status !== "PAYMENT_REVIEW")) return;
  // Reservasi yang sempat kedaluwarsa dipesan ulang dulu; kalau stok sudah habis, pembayaran ditolak dengan pesan jelas.
  const expired = await tx.stockReservation.findMany({ where: { refType: "ORDER", refId: order.id, status: "ACTIVE", expiresAt: { lte: now } }, select: { id: true } });
  if (expired.length > 0) await tx.stockReservation.updateMany({ where: { id: { in: expired.map((r) => r.id) } }, data: { expiresAt: null } });
  const committed = await commitReservations(tx, { refType: "ORDER", refId: order.id, movementType: "SALE", actorId, note: order.code });
  if (committed === 0) throw new UserFacingError(`Stok untuk ${order.code} sudah dilepas. Hubungi pelanggan sebelum menerima pembayaran.`);
  await tx.order.update({ where: { id: order.id }, data: { status: "PROCESSING", rejectReason: null } });
  void now;
}

export async function createDraft(
  tx: Tx,
  input: { source: "WORKORDER" | "COUNTER" | "ORDER"; workOrderId?: string; customerId?: string | null; actorId: string | null; now: Date },
) {
  const code = await nextDocNumber(tx, "N", input.now);
  return tx.invoice.create({
    data: { code, source: input.source, workOrderId: input.workOrderId, customerId: input.customerId ?? null, createdById: input.actorId },
    select: { id: true, code: true },
  });
}

/** Void nota: poin dibalik, pembayaran diterima dicatat REFUND, bukti tertunda ditolak, part opsional kembali ke stok. */
export async function voidInvoiceTx(tx: Tx, input: { invoiceId: string; reason: string; returnStock: boolean; actorId: string | null; now: Date }) {
  const { now, actorId, reason } = input;
  const inv = await lockInvoice(tx, input.invoiceId);
  if (inv.status === "VOID") throw new UserFacingError("Nota sudah dibatalkan.");
  if (inv.status !== "DRAFT") {
    const pts = await tx.pointEntry.aggregate({ where: { invoiceId: inv.id }, _sum: { delta: true } });
    const net = pts._sum.delta ?? 0;
    if (net !== 0 && inv.customerId) {
      await tx.pointEntry.create({ data: { customerId: inv.customerId, delta: -net, reason: "REVERSAL", invoiceId: inv.id, note: reason, at: now } });
    }
    const accepted = await tx.payment.findMany({ where: { invoiceId: inv.id, status: "ACCEPTED" }, select: { id: true, amount: true, accountId: true } });
    for (const p of accepted) {
      if (!p.accountId) continue;
      await tx.cashEntry.create({ data: { accountId: p.accountId, date: now, direction: "OUT", amount: p.amount, kind: "REFUND", refId: p.id, note: `Void ${inv.code}`, actorId } });
    }
    await tx.payment.updateMany({ where: { invoiceId: inv.id, status: "PENDING_REVIEW" }, data: { status: "REJECTED", rejectReason: "Nota dibatalkan", verifiedAt: now, verifiedById: actorId } });
    if (input.returnStock) {
      const parts = await tx.invoiceItem.findMany({ where: { invoiceId: inv.id, kind: "PART", productId: { not: null } }, select: { productId: true, qty: true } });
      for (const p of parts) {
        // Nota WO: catat dengan ref WO supaya nota pengganti menghitung selisih stok dengan benar.
        const ref = inv.workOrderId ? { refType: "WORKORDER", refId: inv.workOrderId } : { refType: "INVOICE", refId: inv.id };
        await adjustStock(tx, { productId: p.productId!, qty: p.qty, type: "RETURN", ...ref, actorId, note: `Void ${inv.code}` });
      }
    }
  }
  await tx.invoice.update({ where: { id: inv.id }, data: { status: "VOID", voidedAt: now, voidReason: reason } });
  if (inv.workOrderId) await addWoEvent(tx, { workOrderId: inv.workOrderId, type: "NOTE", actorId, note: `Nota ${inv.code} dibatalkan: ${reason}` });
  return inv;
}
