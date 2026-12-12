// Logika pesanan toko yang murni (tanpa DB), SPEC 6.7.

export const PAYMENT_WINDOW_HOURS = 24;
export const ORDER_LINK_DAYS_AFTER_CLOSE = 30;
export const MAX_CART_LINES = 20;
export const MAX_QTY_PER_LINE = 20;
/** Isi formulir lebih cepat dari ini dianggap bot (SPEC 10.2). */
export const MIN_FILL_MS = 3_000;

export type CartLine = { productId: string; qty: number };

/** Gabungkan baris produk yang sama, buang qty tidak sah, dan batasi jumlah baris/qty. */
export function normalizeCart(lines: ReadonlyArray<{ productId: unknown; qty: unknown }>): CartLine[] {
  const merged = new Map<string, number>();
  for (const line of lines) {
    if (typeof line.productId !== "string" || line.productId.length === 0 || line.productId.length > 64) continue;
    const qty = typeof line.qty === "number" && Number.isFinite(line.qty) ? Math.floor(line.qty) : 0;
    if (qty < 1) continue;
    merged.set(line.productId, Math.min(MAX_QTY_PER_LINE, (merged.get(line.productId) ?? 0) + qty));
  }
  return [...merged].slice(0, MAX_CART_LINES).map(([productId, qty]) => ({ productId, qty }));
}

export type PricedLine = { qty: number; unitPrice: number; weightGram: number };

export function computeOrderTotals(lines: PricedLine[], shippingCost: number | null) {
  const itemsTotal = lines.reduce((sum, l) => sum + l.qty * l.unitPrice, 0);
  const weightGram = lines.reduce((sum, l) => sum + l.qty * l.weightGram, 0);
  return { itemsTotal, weightGram, grandTotal: shippingCost === null ? null : itemsTotal + shippingCost };
}

/** Kelompok berat untuk cache ongkir: dibulatkan ke atas per 1 kg, minimal 1 kg. */
export function weightGroupKg(weightGram: number): number {
  return Math.max(1, Math.ceil(weightGram / 1000));
}

export function paymentDeadline(from: Date): Date {
  return new Date(from.getTime() + PAYMENT_WINDOW_HOURS * 60 * 60 * 1000);
}

/** Pesanan menunggu bayar yang lewat batas waktu dianggap kedaluwarsa walau cron belum jalan. */
export function effectiveOrderStatus<S extends string>(status: S | "EXPIRED", expiresAt: Date, now = new Date()): S | "EXPIRED" {
  return status === "AWAITING_PAYMENT" && expiresAt.getTime() <= now.getTime() ? "EXPIRED" : status;
}

/** Link /o/ berlaku sampai 30 hari setelah pesanan selesai, batal, atau kedaluwarsa (SPEC 4.2). */
export function isOrderLinkActive(order: { closedAt: Date | null }, now = new Date()): boolean {
  if (!order.closedAt) return true;
  return now.getTime() < order.closedAt.getTime() + ORDER_LINK_DAYS_AFTER_CLOSE * 24 * 60 * 60 * 1000;
}

/** Waktu isi formulir masuk akal (honeypot kedua). */
export function isHumanFillTime(startedAt: number, now = Date.now()): boolean {
  return Number.isFinite(startedAt) && now - startedAt >= MIN_FILL_MS && now - startedAt < 24 * 60 * 60 * 1000;
}
