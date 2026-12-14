import { describe, expect, it } from "vitest";
import { addMonths, agingBucket, delta, isDateKey, monthsIn, previousPeriod, profitLoss, resolvePeriod, toCsv } from "@/modules/finance/service";

describe("periode laporan", () => {
  const today = "2026-12-14";
  it("bulan ini → tanggal 1 sampai hari ini (eksklusif besok)", () => {
    expect(resolvePeriod({}, today)).toMatchObject({ key: "bulan-ini", from: "2026-12-01", to: "2026-12-15" });
  });
  it("bulan lalu, 7 hari, tahun ini, 12 bulan", () => {
    expect(resolvePeriod({ p: "bulan-lalu" }, today)).toMatchObject({ from: "2026-11-01", to: "2026-12-01" });
    expect(resolvePeriod({ p: "7-hari" }, today)).toMatchObject({ from: "2026-12-08", to: "2026-12-15" });
    expect(resolvePeriod({ p: "tahun-ini" }, today)).toMatchObject({ from: "2026-01-01", to: "2026-12-15" });
    expect(resolvePeriod({ p: "12-bulan" }, today)).toMatchObject({ from: "2026-01-01", to: "2026-12-15" });
  });
  it("rentang khusus divalidasi; tanggal mustahil diabaikan", () => {
    expect(resolvePeriod({ dari: "2026-03-01", sampai: "2026-03-31" }, today)).toMatchObject({ key: "custom", from: "2026-03-01", to: "2026-04-01" });
    expect(resolvePeriod({ dari: "2026-02-30", sampai: "2026-03-31" }, today).key).toBe("bulan-ini");
    expect(resolvePeriod({ dari: "2026-05-01", sampai: "2026-04-01" }, today).key).toBe("bulan-ini");
    expect(isDateKey("2026-13-01")).toBe(false);
  });
  it("pembanding: bulan berjalan vs bulan lalu sampai tanggal yang sama; bulan penuh vs bulan penuh", () => {
    expect(previousPeriod(resolvePeriod({}, today))).toMatchObject({ from: "2026-11-01", to: "2026-11-15" });
    expect(previousPeriod(resolvePeriod({ p: "bulan-lalu" }, today))).toMatchObject({ from: "2026-10-01", to: "2026-11-01" });
    expect(previousPeriod(resolvePeriod({ p: "7-hari" }, today))).toMatchObject({ from: "2026-12-01", to: "2026-12-08" });
    // 31 Maret: pembanding tidak melewati awal bulan berjalan.
    expect(previousPeriod(resolvePeriod({}, "2026-03-31"))).toMatchObject({ from: "2026-02-01", to: "2026-03-01" });
  });
  it("bulan dalam periode dan geser bulan melewati tahun", () => {
    expect(monthsIn({ key: "x", label: "", from: "2026-11-10", to: "2027-01-05" })).toEqual(["2026-11-01", "2026-12-01", "2027-01-01"]);
    expect(addMonths("2026-01-31", -1)).toBe("2025-12-01");
  });
});

describe("laba rugi", () => {
  it("pendapatan − HPP − beban, pembelian stok tidak ikut", () => {
    const pl = profitLoss({ labor: 3_000_000, parts: 5_000_000, shipping: 100_000, other: 0, invoiceDeductions: 200_000, cogs: 3_500_000, expensesByCategory: [{ name: "Listrik", amount: 400_000 }, { name: "Sewa", amount: 1_000_000 }], payroll: 2_000_000 });
    expect(pl.revenue).toBe(7_900_000);
    expect(pl.grossProfit).toBe(4_400_000);
    expect(pl.opex).toBe(3_400_000);
    expect(pl.netProfit).toBe(1_000_000);
    expect(pl.grossMargin).toBe(55.7);
  });
  it("tanpa pendapatan: margin null, bukan NaN", () => {
    expect(profitLoss({ labor: 0, parts: 0, shipping: 0, other: 0, invoiceDeductions: 0, cogs: 0, expensesByCategory: [], payroll: 0 }).grossMargin).toBeNull();
  });
});

describe("pembanding, umur piutang, CSV", () => {
  it("delta naik/turun/datar dan persen null saat pembanding 0", () => {
    expect(delta(120, 100)).toEqual({ diff: 20, pct: 20, dir: "up" });
    expect(delta(50, 100)).toEqual({ diff: -50, pct: -50, dir: "down" });
    expect(delta(5, 0)).toEqual({ diff: 5, pct: null, dir: "up" });
    expect(delta(0, 0).dir).toBe("flat");
  });
  it("umur piutang per kelompok", () => {
    const now = new Date("2026-12-14T05:00:00Z");
    const ago = (d: number) => new Date(now.getTime() - d * 86_400_000);
    expect(agingBucket(ago(0), now)).toBe("0-7");
    expect(agingBucket(ago(8), now)).toBe("8-30");
    expect(agingBucket(ago(45), now)).toBe("31-60");
    expect(agingBucket(ago(90), now)).toBe("60+");
  });
  it("CSV: titik koma, BOM, kutip, dan aman dari formula", () => {
    const csv = toCsv([["Nama", "Jumlah"], ['Toko "A"; Solo', 1500], ["=HYPERLINK()", -200]]);
    expect(csv.startsWith("﻿")).toBe(true);
    expect(csv).toContain('"Toko ""A""; Solo";1500');
    expect(csv).toContain("'=HYPERLINK();-200");
  });
});
