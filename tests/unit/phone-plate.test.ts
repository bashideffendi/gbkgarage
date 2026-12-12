import { describe, expect, it } from "vitest";
import { formatPhone, normalizePhone } from "@/lib/phone";
import { formatPlate, normalizePlate } from "@/lib/plate";

describe("normalizePhone", () => {
  it.each([
    ["0812-3456-7890", "6281234567890"],
    ["+62 812 3456 7890", "6281234567890"],
    ["6281234567890", "6281234567890"],
    ["81234567890", "6281234567890"],
    ["(0812) 3456 789", "628123456789"],
  ])("%s → %s", (input, expected) => {
    expect(normalizePhone(input)).toBe(expected);
  });

  it.each(["", "0271-123456", "12345", "+1 415 555 0100", "0812"])("menolak %s", (input) => {
    expect(normalizePhone(input)).toBeNull();
  });
});

describe("formatPhone", () => {
  it("mengembalikan ke bentuk lokal berkelompok", () => {
    expect(formatPhone("6281234567890")).toBe("0812-3456-7890");
    expect(formatPhone("628123456789")).toBe("0812-3456-789");
  });
});

describe("plat", () => {
  it.each([
    ["ad 1234 xy", "AD1234XY"],
    ["AD-1234-XY", "AD1234XY"],
    ["b 1 a", "B1A"],
    ["H 9876", "H9876"],
  ])("normalisasi %s → %s", (input, expected) => {
    expect(normalizePlate(input)).toBe(expected);
  });

  it.each(["", "1234", "ABC 1234 XY", "AD 12345 XY", "AD 1234 WXYZ"])("menolak %s", (input) => {
    expect(normalizePlate(input)).toBeNull();
  });

  it("menampilkan dengan spasi di batas huruf–angka", () => {
    expect(formatPlate("AD1234XY")).toBe("AD 1234 XY");
    expect(formatPlate("H9876")).toBe("H 9876");
    expect(formatPlate("B1A")).toBe("B 1 A");
  });
});
