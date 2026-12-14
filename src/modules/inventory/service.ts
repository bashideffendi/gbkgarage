// Logika inventaris yang murni (SPEC 6.5). Diuji di tests/unit/inventory-service.test.ts.

/**
 * Harga modal rata-rata bergerak saat pembelian masuk:
 * costAvg = (onHand × costAvg + qty × unitCost) / (onHand + qty), dibulatkan ke rupiah.
 * Stok lama yang minus tidak mungkin (lib/stock), tapi stok 0 berarti harga modal = harga beli baru.
 */
export function movingAverageCost(onHand: number, costAvg: number, qty: number, unitCost: number): number {
  if (!Number.isInteger(qty) || qty <= 0) throw new Error("qty pembelian harus bilangan bulat > 0");
  if (!Number.isInteger(unitCost) || unitCost < 0) throw new Error("harga beli tidak valid");
  const base = Math.max(0, onHand);
  return Math.round((base * costAvg + qty * unitCost) / (base + qty));
}

export type PurchaseLine = { productId: string; qty: number; unitCost: number };

export function purchaseTotal(lines: PurchaseLine[]): number {
  return lines.reduce((s, l) => s + l.qty * l.unitCost, 0);
}

/** Gabungkan baris produk yang sama dalam satu pembelian (harga beli dirata-rata tertimbang). */
export function mergePurchaseLines(lines: PurchaseLine[]): PurchaseLine[] {
  const map = new Map<string, { qty: number; total: number }>();
  for (const l of lines) {
    const cur = map.get(l.productId) ?? { qty: 0, total: 0 };
    map.set(l.productId, { qty: cur.qty + l.qty, total: cur.total + l.qty * l.unitCost });
  }
  return [...map].map(([productId, v]) => ({ productId, qty: v.qty, unitCost: Math.round(v.total / v.qty) }));
}

export type OpnameLine = { productId: string; systemQty: number; countedQty: number | null };

/** Selisih opname: hanya baris yang dihitung dan berbeda. Positif = fisik lebih banyak. */
export function opnameDiffs(lines: OpnameLine[]): Array<{ productId: string; diff: number }> {
  return lines.flatMap((l) => (l.countedQty === null || l.countedQty === l.systemQty ? [] : [{ productId: l.productId, diff: l.countedQty - l.systemQty }]));
}

export function opnameProgress(lines: OpnameLine[]): { counted: number; total: number; mismatched: number } {
  return { counted: lines.filter((l) => l.countedQty !== null).length, total: lines.length, mismatched: opnameDiffs(lines).length };
}

export type StockLevel = "OUT" | "LOW" | "OK";
export function stockLevel(available: number, minStock: number): StockLevel {
  if (available <= 0) return "OUT";
  if (minStock > 0 && available <= minStock) return "LOW";
  return "OK";
}
export const STOCK_LEVEL_LABEL: Record<StockLevel, string> = { OUT: "Habis", LOW: "Menipis", OK: "Aman" };

export const MOVEMENT_LABEL = {
  PURCHASE: "Pembelian",
  SALE: "Penjualan",
  WORKORDER: "Dipakai WO",
  ADJUSTMENT: "Penyesuaian",
  OPNAME: "Opname",
  RETURN: "Retur",
} as const;

export const OPNAME_STATUS_LABEL = { OPEN: "Sedang dihitung", SUBMITTED: "Menunggu persetujuan", APPROVED: "Disetujui", CANCELLED: "Dibatalkan" } as const;
