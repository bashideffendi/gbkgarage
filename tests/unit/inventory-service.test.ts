import { describe, expect, it } from "vitest";
import { mergePurchaseLines, movingAverageCost, opnameDiffs, opnameProgress, purchaseTotal, stockLevel } from "@/modules/inventory/service";

describe("movingAverageCost", () => {
  it("menghitung rata-rata tertimbang dan membulatkan ke rupiah", () => {
    expect(movingAverageCost(10, 100_000, 5, 115_000)).toBe(105_000);
    expect(movingAverageCost(3, 10_000, 4, 10_001)).toBe(10_001); // 70004/7 = 10000.57
    expect(movingAverageCost(1, 1, 2, 2)).toBe(2); // 5/3 = 1.67
  });
  it("stok kosong: modal = harga beli baru", () => {
    expect(movingAverageCost(0, 50_000, 6, 42_000)).toBe(42_000);
  });
  it("menolak qty atau harga tidak sah", () => {
    expect(() => movingAverageCost(1, 1, 0, 1)).toThrow();
    expect(() => movingAverageCost(1, 1, 1, -5)).toThrow();
    expect(() => movingAverageCost(1, 1, 1.5, 5)).toThrow();
  });
});

describe("pembelian", () => {
  it("total dan penggabungan baris produk sama", () => {
    const lines = [
      { productId: "a", qty: 2, unitCost: 10_000 },
      { productId: "b", qty: 1, unitCost: 5_000 },
      { productId: "a", qty: 1, unitCost: 13_000 },
    ];
    expect(purchaseTotal(lines)).toBe(38_000);
    expect(mergePurchaseLines(lines)).toEqual([
      { productId: "a", qty: 3, unitCost: 11_000 },
      { productId: "b", qty: 1, unitCost: 5_000 },
    ]);
  });
});

describe("opname", () => {
  const lines = [
    { productId: "a", systemQty: 5, countedQty: 5 },
    { productId: "b", systemQty: 5, countedQty: 3 },
    { productId: "c", systemQty: 0, countedQty: 2 },
    { productId: "d", systemQty: 4, countedQty: null },
  ];
  it("hanya baris terhitung yang berbeda yang jadi selisih", () => {
    expect(opnameDiffs(lines)).toEqual([
      { productId: "b", diff: -2 },
      { productId: "c", diff: 2 },
    ]);
    expect(opnameProgress(lines)).toEqual({ counted: 3, total: 4, mismatched: 2 });
  });
});

describe("stockLevel", () => {
  it("habis, menipis, aman", () => {
    expect(stockLevel(0, 3)).toBe("OUT");
    expect(stockLevel(3, 3)).toBe("LOW");
    expect(stockLevel(4, 3)).toBe("OK");
    expect(stockLevel(1, 0)).toBe("OK");
  });
});
