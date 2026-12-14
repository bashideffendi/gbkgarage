import { DEFAULT_LOYALTY, maxRedeemablePoints, type LoyaltyRules } from "@/modules/loyalty/service";

// Aturan nota dan pembayaran (SPEC 6.6). Murni, diuji di tests/unit/invoice-service.test.ts.

export const INVOICE_STATUS_LABEL = {
  DRAFT: "Draf",
  UNPAID: "Belum dibayar",
  PARTIAL: "Dibayar sebagian",
  PAID: "Lunas",
  VOID: "Dibatalkan",
} as const;
export type InvoiceStatus = keyof typeof INVOICE_STATUS_LABEL;

export const INVOICE_STATUS_TONE: Record<InvoiceStatus, "neutral" | "attention" | "info" | "ok" | "urgent"> = {
  DRAFT: "neutral",
  UNPAID: "attention",
  PARTIAL: "info",
  PAID: "ok",
  VOID: "neutral",
};

export const PAYMENT_METHOD_LABEL = { CASH: "Tunai", TRANSFER: "Transfer", QRIS: "QRIS" } as const;
export type PaymentMethod = keyof typeof PAYMENT_METHOD_LABEL;

export const PAYMENT_STATUS_LABEL = { PENDING_REVIEW: "Menunggu diperiksa", ACCEPTED: "Diterima", REJECTED: "Ditolak" } as const;

/** Batas diskon ADMIN (persen subtotal) [T10, asumsi]. OWNER tanpa batas. */
export const ADMIN_DISCOUNT_MAX_PCT = 10;

export type Line = { qty: number; unitPrice: number; discount: number };

export function lineTotal(l: Line): number {
  return l.qty * l.unitPrice - l.discount;
}

export type TotalsInput = { items: Line[]; discount: number; pointsRedeemed: number };
export type Totals = { subtotal: number; discount: number; pointsRedeemed: number; pointsValue: number; total: number };

export type TotalsCheck = { ok: true; totals: Totals } | { ok: false; reason: string };

/**
 * subtotal = Σ (qty × unitPrice − diskon baris); total = subtotal − diskon nota − nilai poin. Tanpa PPN (T7).
 * Semua angka bilangan bulat rupiah.
 */
export function computeTotals(input: TotalsInput, rules: LoyaltyRules = DEFAULT_LOYALTY, pointBalance = Infinity): TotalsCheck {
  for (const l of input.items) {
    if (!Number.isInteger(l.qty) || l.qty < 1) return { ok: false, reason: "Jumlah harus bilangan bulat minimal 1." };
    if (!Number.isInteger(l.unitPrice) || l.unitPrice < 0) return { ok: false, reason: "Harga tidak valid." };
    if (!Number.isInteger(l.discount) || l.discount < 0) return { ok: false, reason: "Diskon tidak valid." };
    if (l.discount > l.qty * l.unitPrice) return { ok: false, reason: "Diskon baris melebihi harga baris." };
  }
  const subtotal = input.items.reduce((s, l) => s + lineTotal(l), 0);
  if (!Number.isInteger(input.discount) || input.discount < 0) return { ok: false, reason: "Diskon tidak valid." };
  if (input.discount > subtotal) return { ok: false, reason: "Diskon nota melebihi subtotal." };
  const points = input.pointsRedeemed;
  if (!Number.isInteger(points) || points < 0) return { ok: false, reason: "Poin tidak valid." };
  const maxPoints = maxRedeemablePoints(subtotal - input.discount, Number.isFinite(pointBalance) ? pointBalance : Number.MAX_SAFE_INTEGER, rules);
  if (points > maxPoints) {
    return { ok: false, reason: points > pointBalance ? "Saldo poin pelanggan tidak cukup." : `Poin maksimal ${maxPoints} untuk nota ini.` };
  }
  const pointsValue = points * rules.pointValue;
  return { ok: true, totals: { subtotal, discount: input.discount, pointsRedeemed: points, pointsValue, total: subtotal - input.discount - pointsValue } };
}

/** Diskon total (baris + nota) sebagai persen dari harga kotor. */
export function discountPercent(items: Line[], invoiceDiscount: number): number {
  const gross = items.reduce((s, l) => s + l.qty * l.unitPrice, 0);
  if (gross <= 0) return 0;
  const disc = items.reduce((s, l) => s + l.discount, 0) + invoiceDiscount;
  return (disc / gross) * 100;
}

/** ADMIN dibatasi diskon ≤ batas di Pengaturan; OWNER bebas. */
export function checkDiscountLimit(role: "OWNER" | "ADMIN" | "MEKANIK", items: Line[], invoiceDiscount: number, maxPct = ADMIN_DISCOUNT_MAX_PCT): { ok: true } | { ok: false; reason: string } {
  if (role === "OWNER") return { ok: true };
  const pct = discountPercent(items, invoiceDiscount);
  return pct <= maxPct + 1e-9 ? { ok: true } : { ok: false, reason: `Diskon maksimal ${maxPct}% untuk Admin. Minta Pemilik untuk diskon lebih besar.` };
}

/** Status nota dari pembayaran ACCEPTED (SPEC 6.6). */
export function deriveStatus(input: { issued: boolean; voided: boolean; total: number; paidTotal: number }): InvoiceStatus {
  if (input.voided) return "VOID";
  if (!input.issued) return "DRAFT";
  if (input.paidTotal >= input.total) return "PAID";
  if (input.paidTotal > 0) return "PARTIAL";
  return "UNPAID";
}

/** Sisa tagihan. */
export function remaining(total: number, paidTotal: number): number {
  return Math.max(0, total - paidTotal);
}

/** Pembayaran tidak boleh melebihi sisa (lebih bayar tidak diterima). */
export function checkPaymentAmount(amount: number, total: number, paidTotal: number): { ok: true } | { ok: false; reason: string } {
  if (!Number.isInteger(amount) || amount <= 0) return { ok: false, reason: "Jumlah bayar harus lebih dari 0." };
  const left = remaining(total, paidTotal);
  if (left === 0) return { ok: false, reason: "Nota ini sudah lunas." };
  if (amount > left) return { ok: false, reason: "Jumlah melebihi sisa tagihan. Kembalian dihitung di layar, bukan disimpan." };
  return { ok: true };
}

/** Kembalian tunai di kasir (tidak disimpan). null = uang kurang. */
export function cashChange(given: number, due: number): number | null {
  if (given < due) return null;
  return given - due;
}

/**
 * Selisih stok saat nota WO diterbitkan: part di nota dibandingkan part yang sudah keluar lewat WO.
 * Positif = perlu dikeluarkan lagi, negatif = dikembalikan ke stok.
 */
export function stockDelta(invoiceQty: Map<string, number>, committedQty: Map<string, number>): Map<string, number> {
  const out = new Map<string, number>();
  for (const id of new Set([...invoiceQty.keys(), ...committedQty.keys()])) {
    const d = (invoiceQty.get(id) ?? 0) - (committedQty.get(id) ?? 0);
    if (d !== 0) out.set(id, d);
  }
  return out;
}
