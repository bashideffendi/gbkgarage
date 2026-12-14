import { describe, expect, it } from "vitest";
import { cashChange, checkDiscountLimit, checkPaymentAmount, computeTotals, deriveStatus, stockDelta } from "@/modules/invoice/service";
import { maxRedeemablePoints, pointsEarned } from "@/modules/loyalty/service";

describe("computeTotals", () => {
  const items = [
    { qty: 2, unitPrice: 45_000, discount: 0 },
    { qty: 1, unitPrice: 150_000, discount: 10_000 },
  ];
  it("menghitung subtotal, diskon, poin, dan total", () => {
    const r = computeTotals({ items, discount: 5_000, pointsRedeemed: 100 });
    expect(r).toEqual({ ok: true, totals: { subtotal: 230_000, discount: 5_000, pointsRedeemed: 100, pointsValue: 10_000, total: 215_000 } });
  });
  it("menolak diskon baris melebihi harga", () => {
    expect(computeTotals({ items: [{ qty: 1, unitPrice: 1000, discount: 2000 }], discount: 0, pointsRedeemed: 0 }).ok).toBe(false);
  });
  it("menolak diskon nota melebihi subtotal", () => {
    expect(computeTotals({ items, discount: 999_999, pointsRedeemed: 0 }).ok).toBe(false);
  });
  it("membatasi poin 50% subtotal dan saldo", () => {
    // 50% dari 230.000 = 115.000 = 1150 poin
    expect(computeTotals({ items, discount: 0, pointsRedeemed: 1151 }).ok).toBe(false);
    expect(computeTotals({ items, discount: 0, pointsRedeemed: 1150 }).ok).toBe(true);
    const short = computeTotals({ items, discount: 0, pointsRedeemed: 200 }, undefined, 100);
    expect(short).toEqual({ ok: false, reason: "Saldo poin pelanggan tidak cukup." });
  });
  it("menolak qty bukan bilangan bulat", () => {
    expect(computeTotals({ items: [{ qty: 1.5, unitPrice: 1000, discount: 0 }], discount: 0, pointsRedeemed: 0 }).ok).toBe(false);
  });
});

describe("batas diskon ADMIN", () => {
  const items = [{ qty: 1, unitPrice: 100_000, discount: 5_000 }];
  it("ADMIN boleh sampai 10%", () => {
    expect(checkDiscountLimit("ADMIN", items, 5_000).ok).toBe(true);
    expect(checkDiscountLimit("ADMIN", items, 5_001).ok).toBe(false);
  });
  it("OWNER bebas", () => {
    expect(checkDiscountLimit("OWNER", items, 50_000).ok).toBe(true);
  });
});

describe("status dan pembayaran", () => {
  it("status dari pembayaran diterima", () => {
    expect(deriveStatus({ issued: false, voided: false, total: 100, paidTotal: 0 })).toBe("DRAFT");
    expect(deriveStatus({ issued: true, voided: false, total: 100, paidTotal: 0 })).toBe("UNPAID");
    expect(deriveStatus({ issued: true, voided: false, total: 100, paidTotal: 40 })).toBe("PARTIAL");
    expect(deriveStatus({ issued: true, voided: false, total: 100, paidTotal: 100 })).toBe("PAID");
    expect(deriveStatus({ issued: true, voided: false, total: 0, paidTotal: 0 })).toBe("PAID");
    expect(deriveStatus({ issued: true, voided: true, total: 100, paidTotal: 100 })).toBe("VOID");
  });
  it("lebih bayar ditolak", () => {
    expect(checkPaymentAmount(60, 100, 50).ok).toBe(false);
    expect(checkPaymentAmount(50, 100, 50).ok).toBe(true);
    expect(checkPaymentAmount(1, 100, 100).ok).toBe(false);
    expect(checkPaymentAmount(0, 100, 0).ok).toBe(false);
  });
  it("kembalian tunai", () => {
    expect(cashChange(100_000, 85_000)).toBe(15_000);
    expect(cashChange(50_000, 85_000)).toBeNull();
  });
});

describe("loyalti", () => {
  it("1 poin per Rp10.000", () => {
    expect(pointsEarned(129_999)).toBe(12);
    expect(pointsEarned(0)).toBe(0);
  });
  it("poin maksimal", () => {
    expect(maxRedeemablePoints(100_000, 9999)).toBe(500);
    expect(maxRedeemablePoints(100_000, 30)).toBe(30);
  });
});

describe("stockDelta", () => {
  it("selisih part nota vs yang sudah keluar", () => {
    const d = stockDelta(
      new Map([
        ["a", 2],
        ["b", 1],
      ]),
      new Map([
        ["a", 2],
        ["c", 1],
      ]),
    );
    expect([...d.entries()].sort()).toEqual([
      ["b", 1],
      ["c", -1],
    ]);
  });
});
