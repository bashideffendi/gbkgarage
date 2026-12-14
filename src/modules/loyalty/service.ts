// Aturan poin (SPEC 6.8, angka [asumsi] T8). Murni, diuji di tests/unit/invoice-service.test.ts.

export type LoyaltyRules = {
  /** Rupiah per 1 poin yang didapat. */
  earnPer: number;
  /** Nilai 1 poin saat ditukar (rupiah). */
  pointValue: number;
  /** Maksimal porsi subtotal yang boleh dibayar dengan poin (0–1). */
  maxRedeemRatio: number;
};

export const DEFAULT_LOYALTY: LoyaltyRules = { earnPer: 10_000, pointValue: 100, maxRedeemRatio: 0.5 };

/** Poin dari nota lunas: 1 poin per Rp10.000 total setelah diskon (ongkir tidak dihitung). */
export function pointsEarned(totalExcludingShipping: number, rules: LoyaltyRules = DEFAULT_LOYALTY): number {
  if (totalExcludingShipping <= 0) return 0;
  return Math.floor(totalExcludingShipping / rules.earnPer);
}

/** Poin maksimal yang boleh ditukar di nota ini. */
export function maxRedeemablePoints(subtotalAfterDiscount: number, balance: number, rules: LoyaltyRules = DEFAULT_LOYALTY): number {
  const byRatio = Math.floor((Math.max(0, subtotalAfterDiscount) * rules.maxRedeemRatio) / rules.pointValue);
  return Math.max(0, Math.min(balance, byRatio));
}
