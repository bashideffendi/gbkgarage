import type { Tx } from "@/lib/db";
import { nextDocNumber } from "@/lib/doc-number";
import { UserFacingError } from "@/lib/errors";
import { adjustStock } from "@/lib/stock";
import { mergePurchaseLines, movingAverageCost, opnameDiffs, purchaseTotal, type PurchaseLine } from "./service";

// Inventaris yang menyentuh DB. Stok tetap hanya lewat lib/stock (adjustStock).

/**
 * Pembelian stok masuk (OWNER): harga modal rata-rata bergerak diperbarui, stok bertambah (PURCHASE),
 * dan kalau dibayar, kas keluar dengan jenis PURCHASE, bukan pengeluaran (CLAUDE.md aturan 11).
 */
export async function recordPurchase(
  tx: Tx,
  input: { supplierId: string; date: Date; lines: PurchaseLine[]; accountId: string | null; note: string | null; actorId: string | null; now: Date },
) {
  const lines = mergePurchaseLines(input.lines);
  const supplier = await tx.supplier.findUnique({ where: { id: input.supplierId }, select: { id: true, name: true } });
  if (!supplier) throw new UserFacingError("Supplier tidak ditemukan.");
  const ids = lines.map((l) => l.productId).sort();
  // Kunci produk dulu supaya onHand & costAvg yang dipakai rumus tidak berubah di tengah jalan.
  const products = await tx.$queryRaw<Array<{ id: string; name: string; onHand: number; costAvg: number }>>`
    SELECT id, name, "onHand", "costAvg" FROM product WHERE id = ANY(${ids}::text[]) ORDER BY id FOR UPDATE`;
  const byId = new Map(products.map((p) => [p.id, p]));
  for (const l of lines) {
    const p = byId.get(l.productId);
    if (!p) throw new UserFacingError("Ada produk yang tidak ditemukan. Muat ulang halaman.");
  }
  if (input.accountId) {
    const acc = await tx.cashAccount.findUnique({ where: { id: input.accountId }, select: { active: true } });
    if (!acc?.active) throw new UserFacingError("Akun kas tidak aktif.");
  }
  const total = purchaseTotal(lines);
  const code = await nextDocNumber(tx, "P", input.date);
  const purchase = await tx.purchase.create({
    data: {
      code,
      supplierId: supplier.id,
      date: input.date,
      total,
      accountId: input.accountId,
      paidAt: input.accountId ? input.now : null,
      note: input.note,
      createdById: input.actorId,
      items: { create: lines.map((l) => ({ productId: l.productId, qty: l.qty, unitCost: l.unitCost })) },
    },
    select: { id: true, code: true },
  });
  for (const l of lines) {
    const p = byId.get(l.productId)!;
    await tx.product.update({ where: { id: p.id }, data: { costAvg: movingAverageCost(p.onHand, p.costAvg, l.qty, l.unitCost) } });
    await adjustStock(tx, { productId: p.id, qty: l.qty, type: "PURCHASE", unitCost: l.unitCost, refType: "PURCHASE", refId: purchase.id, actorId: input.actorId, note: code });
  }
  if (input.accountId && total > 0) {
    await tx.cashEntry.create({
      data: { accountId: input.accountId, date: input.now, direction: "OUT", amount: total, kind: "PURCHASE", refId: purchase.id, note: `${code} ${supplier.name}`, actorId: input.actorId },
    });
  }
  return { ...purchase, total };
}

/** Bayar pembelian yang belum lunas (utang supplier). */
export async function payPurchase(tx: Tx, input: { purchaseId: string; accountId: string; actorId: string | null; now: Date }) {
  await tx.$queryRaw`SELECT id FROM purchase WHERE id = ${input.purchaseId} FOR UPDATE`;
  const p = await tx.purchase.findUnique({ where: { id: input.purchaseId }, select: { id: true, code: true, total: true, paidAt: true, supplier: { select: { name: true } } } });
  if (!p) throw new UserFacingError("Pembelian tidak ditemukan.");
  if (p.paidAt) throw new UserFacingError("Pembelian ini sudah dibayar.");
  const acc = await tx.cashAccount.findUnique({ where: { id: input.accountId }, select: { active: true } });
  if (!acc?.active) throw new UserFacingError("Akun kas tidak aktif.");
  await tx.purchase.update({ where: { id: p.id }, data: { accountId: input.accountId, paidAt: input.now } });
  if (p.total > 0) {
    await tx.cashEntry.create({
      data: { accountId: input.accountId, date: input.now, direction: "OUT", amount: p.total, kind: "PURCHASE", refId: p.id, note: `${p.code} ${p.supplier.name}`, actorId: input.actorId },
    });
  }
  return p;
}

/** Mulai opname: potret stok sistem semua part aktif. Hanya satu opname aktif dalam satu waktu. */
export async function startOpname(tx: Tx, input: { note: string | null; actorId: string; now: Date }) {
  const active = await tx.stockOpname.findFirst({ where: { status: { in: ["OPEN", "SUBMITTED"] } }, select: { code: true } });
  if (active) throw new UserFacingError(`Opname ${active.code} masih berjalan. Selesaikan dulu.`);
  const products = await tx.product.findMany({ where: { active: true }, select: { id: true, onHand: true } });
  if (products.length === 0) throw new UserFacingError("Belum ada part aktif di katalog.");
  const code = await nextDocNumber(tx, "SO", input.now);
  return tx.stockOpname.create({
    data: {
      code,
      note: input.note,
      actorId: input.actorId,
      startedAt: input.now,
      items: { create: products.map((p) => ({ productId: p.id, systemQty: p.onHand })) },
    },
    select: { id: true, code: true },
  });
}

export async function lockOpname(tx: Tx, id: string) {
  await tx.$queryRaw`SELECT id FROM stock_opname WHERE id = ${id} FOR UPDATE`;
  const o = await tx.stockOpname.findUnique({ where: { id }, select: { id: true, code: true, status: true } });
  if (!o) throw new UserFacingError("Opname tidak ditemukan.");
  return o;
}

/**
 * Setujui opname (OWNER): selisih hitung fisik vs potret sistem menjadi mutasi OPNAME.
 * Mutasi lain selama penghitungan tetap terhitung karena yang diterapkan adalah selisihnya.
 */
export async function approveOpnameTx(tx: Tx, input: { opnameId: string; actorId: string; now: Date }) {
  const o = await lockOpname(tx, input.opnameId);
  if (o.status !== "SUBMITTED") throw new UserFacingError("Opname belum diajukan atau sudah diputuskan.");
  const items = await tx.stockOpnameItem.findMany({ where: { opnameId: o.id }, select: { productId: true, systemQty: true, countedQty: true } });
  const diffs = opnameDiffs(items);
  for (const d of diffs) {
    await adjustStock(tx, { productId: d.productId, qty: d.diff, type: "OPNAME", refType: "OPNAME", refId: o.id, actorId: input.actorId, note: o.code });
  }
  await tx.stockOpname.update({ where: { id: o.id }, data: { status: "APPROVED", approvedById: input.actorId, finishedAt: input.now } });
  return { ...o, adjusted: diffs.length, net: diffs.reduce((s, d) => s + d.diff, 0) };
}
