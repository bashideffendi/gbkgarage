import type { ReservationRefType, StockMovementType } from "@/generated/prisma/client";
import { UserFacingError } from "./errors";
import type { Db, Tx } from "./db";

// Satu-satunya pintu perubahan stok (CLAUDE.md aturan 4, SPEC 6.5).
// available = onHand − Σ reservasi ACTIVE yang belum kedaluwarsa. Stok tidak boleh minus.

type LockedProduct = { id: string; name: string; onHand: number };

/** Kunci baris produk (SELECT … FOR UPDATE), urut id supaya dua transaksi tidak saling menunggu (deadlock). */
async function lockProducts(tx: Tx, productIds: string[]): Promise<Map<string, LockedProduct>> {
  const ids = [...new Set(productIds)].sort();
  if (ids.length === 0) return new Map();
  const rows = await tx.$queryRaw<LockedProduct[]>`
    SELECT id, name, "onHand" FROM product WHERE id = ANY(${ids}::text[]) ORDER BY id FOR UPDATE`;
  return new Map(rows.map((r) => [r.id, r]));
}

/** Jumlah tersedia per produk (tanpa mengunci). */
export async function getAvailable(client: Tx | Db, productIds: string[], now = new Date()): Promise<Map<string, number>> {
  const ids = [...new Set(productIds)];
  if (ids.length === 0) return new Map();
  const [products, reserved] = await Promise.all([
    client.product.findMany({ where: { id: { in: ids } }, select: { id: true, onHand: true } }),
    client.stockReservation.groupBy({
      by: ["productId"],
      where: { productId: { in: ids }, status: "ACTIVE", OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] },
      _sum: { qty: true },
    }),
  ]);
  const reservedMap = new Map(reserved.map((r) => [r.productId, r._sum.qty ?? 0]));
  return new Map(products.map((p) => [p.id, p.onHand - (reservedMap.get(p.id) ?? 0)]));
}

/** Tahan stok untuk pesanan/WO. Gagal dengan pesan yang aman ditampilkan kalau stok tidak cukup. */
export async function reserve(
  tx: Tx,
  input: { items: Array<{ productId: string; qty: number }>; refType: ReservationRefType; refId: string; expiresAt?: Date | null },
  now = new Date(),
) {
  const locked = await lockProducts(
    tx,
    input.items.map((i) => i.productId),
  );
  const available = await getAvailable(
    tx,
    input.items.map((i) => i.productId),
    now,
  );
  for (const item of input.items) {
    const product = locked.get(item.productId);
    if (!product) throw new UserFacingError("Ada produk yang sudah tidak tersedia. Muat ulang keranjang.");
    const left = available.get(item.productId) ?? 0;
    if (item.qty > left) {
      throw new UserFacingError(
        left > 0
          ? `Stok ${product.name} tinggal ${left}. Kurangi jumlah atau pilih part lain.`
          : `Stok ${product.name} sedang habis. Hapus dari keranjang untuk melanjutkan.`,
      );
    }
  }
  await tx.stockReservation.createMany({
    data: input.items.map((item) => ({
      productId: item.productId,
      qty: item.qty,
      refType: input.refType,
      refId: input.refId,
      expiresAt: input.expiresAt ?? null,
    })),
  });
}

/** Lepas reservasi aktif milik satu pesanan/WO (mis. pesanan kedaluwarsa atau dibatalkan). */
export async function release(tx: Tx, refType: ReservationRefType, refId: string) {
  await tx.stockReservation.updateMany({ where: { refType, refId, status: "ACTIVE" }, data: { status: "RELEASED" } });
}

/** Ubah onHand (+/-) dan catat StockMovement di transaksi yang sama. onHand tidak boleh minus. */
export async function adjustStock(
  tx: Tx,
  input: {
    productId: string;
    qty: number;
    type: StockMovementType;
    note?: string;
    unitCost?: number;
    refType?: string;
    refId?: string;
    actorId?: string | null;
  },
) {
  if (!Number.isInteger(input.qty) || input.qty === 0) throw new Error("qty harus bilangan bulat selain 0");
  const locked = await lockProducts(tx, [input.productId]);
  const product = locked.get(input.productId);
  if (!product) throw new Error(`Produk ${input.productId} tidak ada`);
  if (product.onHand + input.qty < 0) throw new UserFacingError(`Stok ${product.name} tidak boleh minus.`);
  await tx.product.update({ where: { id: input.productId }, data: { onHand: { increment: input.qty } } });
  await tx.stockMovement.create({
    data: {
      productId: input.productId,
      type: input.type,
      qty: input.qty,
      unitCost: input.unitCost,
      refType: input.refType,
      refId: input.refId,
      note: input.note,
      actorId: input.actorId ?? null,
    },
  });
}

/** Status stok untuk toko publik, tanpa angka (SPEC 4.1). */
export function stockStatus(available: number, minStock: number): "IN_STOCK" | "LOW" | "OUT" {
  if (available <= 0) return "OUT";
  if (available <= Math.max(minStock, 2)) return "LOW";
  return "IN_STOCK";
}

/**
 * Komit reservasi aktif menjadi barang keluar fisik (SPEC 6.5): WO saat READY, pesanan saat PROCESSING.
 * Setiap reservasi menjadi StockMovement negatif lewat adjustStock, lalu ditandai COMMITTED.
 */
export async function commitReservations(
  tx: Tx,
  input: { refType: ReservationRefType; refId: string; movementType: StockMovementType; actorId: string | null; note?: string },
) {
  const rows = await tx.stockReservation.findMany({
    where: { refType: input.refType, refId: input.refId, status: "ACTIVE" },
    select: { id: true, productId: true, qty: true },
    orderBy: { productId: "asc" },
  });
  for (const r of rows) {
    await adjustStock(tx, {
      productId: r.productId,
      qty: -r.qty,
      type: input.movementType,
      refType: input.refType,
      refId: input.refId,
      note: input.note,
      actorId: input.actorId,
    });
  }
  if (rows.length > 0) await tx.stockReservation.updateMany({ where: { id: { in: rows.map((r) => r.id) } }, data: { status: "COMMITTED" } });
  return rows.length;
}
