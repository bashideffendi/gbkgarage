import { describe, expect, it } from "vitest";
import { mockRates, normalizeDestination, ongkirCacheKey, pickOption, weightKg } from "@/lib/ongkir";

describe("ongkir", () => {
  it("berat dibulatkan ke atas per 1 kg, minimal 1 kg", () => {
    expect(weightKg(0)).toBe(1);
    expect(weightKg(999)).toBe(1);
    expect(weightKg(1000)).toBe(1);
    expect(weightKg(1001)).toBe(2);
    expect(weightKg(4200)).toBe(5);
  });

  it("tujuan dinormalisasi supaya penulisan berbeda berbagi cache", () => {
    expect(normalizeDestination("Kec. Kartasura, Kab. Sukoharjo")).toBe("kartasura sukoharjo");
    expect(normalizeDestination("kartasura   SUKOHARJO")).toBe("kartasura sukoharjo");
    expect(normalizeDestination("Kota Surakarta")).toBe("surakarta");
  });

  it("kunci cache = tujuan + kelompok berat", () => {
    expect(ongkirCacheKey("Kartasura, Sukoharjo", 800)).toBe("kartasura sukoharjo:1");
    expect(ongkirCacheKey("kartasura sukoharjo", 1000)).toBe(ongkirCacheKey("Kartasura Sukoharjo", 200));
    expect(ongkirCacheKey("kartasura sukoharjo", 1500)).not.toBe(ongkirCacheKey("kartasura sukoharjo", 900));
  });

  it("tarif tiruan stabil, bulat, dan naik sesuai berat", () => {
    const a = mockRates("Surakarta", 1);
    const b = mockRates("Surakarta", 3);
    expect(a).toEqual(mockRates("surakarta", 1));
    for (const o of [...a, ...b]) expect(Number.isInteger(o.cost)).toBe(true);
    expect(b[0]!.cost).toBeGreaterThan(a[0]!.cost);
  });

  it("pilihan pelanggan dicocokkan ke tarif server; harga dari browser tidak dipakai", () => {
    const quote = { destination: "surakarta", weightKg: 1, options: mockRates("surakarta", 1), cached: false };
    expect(pickOption(quote, "JNE", "REG")?.cost).toBe(quote.options[0]!.cost);
    expect(pickOption(quote, "jne", "KILAT")).toBeNull();
    expect(pickOption(null, "jne", "REG")).toBeNull();
  });
});
