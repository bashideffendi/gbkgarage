import { describe, expect, it } from "vitest";
import {
  computeOrderTotals,
  effectiveOrderStatus,
  isHumanFillTime,
  isOrderLinkActive,
  MAX_CART_LINES,
  MAX_QTY_PER_LINE,
  normalizeCart,
  paymentDeadline,
  weightGroupKg,
} from "@/modules/order/service";
import { checkoutSchema } from "@/modules/order/schema";
import { docPeriod, formatDocNumber } from "@/lib/doc-number";
import { rateLimitKey } from "@/lib/rate-limit";
import { stockStatus } from "@/lib/stock";

describe("normalizeCart", () => {
  it("menggabungkan produk yang sama dan membuang qty tidak sah", () => {
    expect(
      normalizeCart([
        { productId: "a", qty: 1 },
        { productId: "a", qty: 2 },
        { productId: "b", qty: 0 },
        { productId: "c", qty: -1 },
        { productId: 5, qty: 1 },
        { productId: "d", qty: 1.7 },
      ]),
    ).toEqual([
      { productId: "a", qty: 3 },
      { productId: "d", qty: 1 },
    ]);
  });

  it("membatasi qty per baris dan jumlah baris", () => {
    expect(normalizeCart([{ productId: "a", qty: 999 }])).toEqual([{ productId: "a", qty: MAX_QTY_PER_LINE }]);
    const many = Array.from({ length: 30 }, (_, i) => ({ productId: `p${i}`, qty: 1 }));
    expect(normalizeCart(many)).toHaveLength(MAX_CART_LINES);
  });
});

describe("computeOrderTotals", () => {
  const lines = [
    { qty: 2, unitPrice: 95_000, weightGram: 950 },
    { qty: 1, unitPrice: 45_000, weightGram: 250 },
  ];
  it("menjumlahkan harga dan berat", () => {
    expect(computeOrderTotals(lines, 18_000)).toEqual({ itemsTotal: 235_000, weightGram: 2_150, grandTotal: 253_000 });
  });
  it("total belum ada kalau ongkir belum ditentukan", () => {
    expect(computeOrderTotals(lines, null).grandTotal).toBeNull();
  });
});

describe("batas waktu dan link", () => {
  const now = new Date("2026-12-13T03:00:00Z");
  it("batas bayar 24 jam", () => {
    expect(paymentDeadline(now).toISOString()).toBe("2026-12-14T03:00:00.000Z");
  });
  it("menunggu bayar yang lewat batas dianggap kedaluwarsa", () => {
    expect(effectiveOrderStatus("AWAITING_PAYMENT", new Date("2026-12-13T02:59:59Z"), now)).toBe("EXPIRED");
    expect(effectiveOrderStatus("AWAITING_PAYMENT", new Date("2026-12-13T03:00:01Z"), now)).toBe("AWAITING_PAYMENT");
    expect(effectiveOrderStatus("PROCESSING", new Date("2026-12-01T00:00:00Z"), now)).toBe("PROCESSING");
  });
  it("link berlaku sampai 30 hari setelah ditutup", () => {
    expect(isOrderLinkActive({ closedAt: null }, now)).toBe(true);
    expect(isOrderLinkActive({ closedAt: new Date("2026-11-14T03:00:01Z") }, now)).toBe(true);
    expect(isOrderLinkActive({ closedAt: new Date("2026-11-13T03:00:00Z") }, now)).toBe(false);
  });
  it("waktu isi formulir minimal 3 detik", () => {
    const t = now.getTime();
    expect(isHumanFillTime(t - 1_000, t)).toBe(false);
    expect(isHumanFillTime(t - 5_000, t)).toBe(true);
    expect(isHumanFillTime(t - 2 * 24 * 60 * 60 * 1000, t)).toBe(false);
  });
});

describe("weightGroupKg", () => {
  it("dibulatkan ke atas, minimal 1 kg", () => {
    expect(weightGroupKg(0)).toBe(1);
    expect(weightGroupKg(1000)).toBe(1);
    expect(weightGroupKg(1001)).toBe(2);
  });
});

describe("nomor dokumen", () => {
  it("prefiks + YYMM WIB + 4 digit", () => {
    expect(formatDocNumber("T", new Date("2026-12-13T03:00:00Z"), 12)).toBe("T2612-0012");
  });
  it("memakai bulan WIB, bukan UTC", () => {
    expect(docPeriod(new Date("2026-12-31T18:00:00Z"))).toBe("2701");
  });
});

describe("rateLimitKey", () => {
  it("jendela tetap per IP", () => {
    const a = rateLimitKey("checkout", "1.2.3.4", new Date("2026-12-13T03:10:00Z"), 3600);
    const b = rateLimitKey("checkout", "1.2.3.4", new Date("2026-12-13T03:50:00Z"), 3600);
    expect(a.key).toBe(b.key);
    expect(a.expiresAt.toISOString()).toBe("2026-12-13T04:00:00.000Z");
  });
});

describe("stockStatus", () => {
  it("tersedia, terbatas, habis", () => {
    expect(stockStatus(0, 3)).toBe("OUT");
    expect(stockStatus(2, 0)).toBe("LOW");
    expect(stockStatus(3, 3)).toBe("LOW");
    expect(stockStatus(10, 3)).toBe("IN_STOCK");
  });
});

describe("checkoutSchema", () => {
  const base = { name: "Budi", phone: "0812 3456 7890", fulfillment: "PICKUP" as const, items: [{ productId: "x", qty: 1 }], startedAt: 1 };
  it("ambil di bengkel tidak butuh alamat", () => {
    expect(checkoutSchema.safeParse(base).success).toBe(true);
  });
  it("kirim wajib alamat dan kota", () => {
    const r = checkoutSchema.safeParse({ ...base, fulfillment: "SHIP" });
    expect(r.success).toBe(false);
    const paths = r.success ? [] : r.error.issues.map((i) => i.path[0]);
    expect(paths).toEqual(expect.arrayContaining(["address", "city"]));
  });
  it("nomor HP harus seluler Indonesia", () => {
    expect(checkoutSchema.safeParse({ ...base, phone: "021-555-1234" }).success).toBe(false);
  });
});

describe("kecocokan generasi", async () => {
  const { compatibilityText, filterProducts } = await import("@/modules/catalog/compat");
  const { SIRION_GENERATIONS: gens, generationLabel } = await import("@/config/sirion");
  it("label ringkas", () => {
    expect(compatibilityText([], gens)).toBe("Cocok semua generasi Sirion");
    expect(compatibilityText(["SIRION-11", "SIRION-18"], gens)).toBe("Cocok Sirion 2011–2017, 2018–2022");
  });
  it("filter generasi menyertakan part universal", () => {
    const items = [
      { id: "a", categorySlug: "rem", compatibleGenerations: ["SIRION-18"] },
      { id: "b", categorySlug: "rem", compatibleGenerations: [] },
      { id: "c", categorySlug: "filter", compatibleGenerations: ["SIRION-11"] },
    ];
    expect(filterProducts(items, null, "SIRION-11").map((p) => p.id)).toEqual(["b", "c"]);
    expect(filterProducts(items, "rem", "SIRION-18").map((p) => p.id)).toEqual(["a", "b"]);
    expect(filterProducts(items, null, null)).toHaveLength(3);
  });
  it("rentang generasi sesuai riset dan tidak tumpang tindih kecuali tahun peralihan", () => {
    expect(gens.map((g) => g.label)).toEqual(["Sirion 2007–2011", "Sirion 2011–2017", "Sirion 2018–2022", "Sirion 2022–Sekarang"]);
    expect(generationLabel("SIRION-11")).toBe("Sirion 2011–2017");
    expect(generationLabel("KODE-LAMA")).toBe("KODE-LAMA");
    expect(generationLabel(null)).toBeNull();
  });
});
