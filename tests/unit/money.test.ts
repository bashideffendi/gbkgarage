import { describe, expect, it } from "vitest";
import { formatRupiah, formatRupiahShort, parseRupiah } from "@/lib/money";

describe("formatRupiah", () => {
  it("memformat dengan titik ribuan tanpa spasi", () => {
    expect(formatRupiah(1_250_000)).toBe("Rp1.250.000");
    expect(formatRupiah(0)).toBe("Rp0");
    expect(formatRupiah(-5_000)).toBe("-Rp5.000");
  });

  it("menolak nilai pecahan", () => {
    expect(() => formatRupiah(1000.5)).toThrow(TypeError);
  });
});

describe("formatRupiahShort", () => {
  it("meringkas juta dan miliar", () => {
    expect(formatRupiahShort(12_500_000)).toBe("Rp12,5 jt");
    expect(formatRupiahShort(2_000_000_000)).toBe("Rp2 M");
  });

  it("di bawah sejuta tetap lengkap", () => {
    expect(formatRupiahShort(850_000)).toBe("Rp850.000");
  });
});

describe("parseRupiah", () => {
  it.each([
    ["Rp1.250.000", 1_250_000],
    ["1.250.000", 1_250_000],
    ["1250000", 1_250_000],
    ["Rp 1.250.000,00", 1_250_000],
    ["rp. 15.000", 15_000],
  ])("%s → %d", (input, expected) => {
    expect(parseRupiah(input)).toBe(expected);
  });

  it.each(["", "abc", "1.250,50", "-5000"])("menolak %s", (input) => {
    expect(parseRupiah(input)).toBeNull();
  });
});
