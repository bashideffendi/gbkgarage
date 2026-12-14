import { describe, expect, it } from "vitest";
import { bpsToPercent, commissionFor, computePayroll, workDays, workedMinutes } from "@/modules/hr/service";

const MON_SAT = [false, true, true, true, true, true, true];

describe("workDays", () => {
  it("menghitung hari buka di periode eksklusif", () => {
    // Des 2026: 31 hari, Minggu tanggal 6, 13, 20, 27.
    expect(workDays("2026-12-01", "2027-01-01", MON_SAT)).toHaveLength(27);
    expect(workDays("2026-12-06", "2026-12-07", MON_SAT)).toHaveLength(0);
  });
});

describe("computePayroll", () => {
  const days = workDays("2026-12-01", "2027-01-01", MON_SAT);
  it("gaji penuh tanpa catatan absen, dikurangi kasbon", () => {
    const r = computePayroll({ baseSalary: 2_700_000, workDays: days, joinedAt: "2025-01-01", attendance: {}, commission: 150_000, bonus: 50_000, advances: 300_000 });
    expect(r).toMatchObject({ workDays: 27, presentDays: 27, base: 2_700_000, gross: 2_900_000, deductions: 300_000, total: 2_600_000 });
  });
  it("prorata untuk yang mulai di tengah periode dan hari tidak hadir", () => {
    const r = computePayroll({ baseSalary: 2_700_000, workDays: days, joinedAt: "2026-12-15", attendance: { "2026-12-16": "ABSENT", "2026-12-17": "SICK" }, commission: 0, bonus: 0, advances: 0 });
    // 15–31 Des: 15 hari kerja (Minggu 20 & 27 libur), 1 tidak hadir → 14/27.
    expect(r.presentDays).toBe(14);
    expect(r.base).toBe(1_400_000);
  });
  it("periode tanpa hari kerja → 0", () => {
    expect(computePayroll({ baseSalary: 1_000_000, workDays: [], joinedAt: "2026-01-01", attendance: {}, commission: 0, bonus: 0, advances: 0 }).base).toBe(0);
  });
});

describe("commissionFor", () => {
  it("dibagi rata antar mekanik dan dibulatkan sekali", () => {
    const lines = [
      { amount: 100_000, mechanicUserIds: ["a", "b"] },
      { amount: 33_333, mechanicUserIds: ["a", "b", "c"] },
      { amount: 50_000, mechanicUserIds: ["b"] },
      { amount: 80_000, mechanicUserIds: [] },
    ];
    expect(commissionFor("a", 1000, lines)).toBe(Math.round(5_000 + 3_333.3 / 3));
    expect(commissionFor("b", 1000, lines)).toBe(Math.round(5_000 + 3_333.3 / 3 + 5_000));
    expect(commissionFor("z", 1000, lines)).toBe(0);
    expect(commissionFor("a", 0, lines)).toBe(0);
  });
});

describe("format", () => {
  it("bps & menit kerja", () => {
    expect(bpsToPercent(1000)).toBe("10%");
    expect(bpsToPercent(750)).toBe("7,5%");
    expect(workedMinutes(new Date("2026-12-14T01:00:00Z"), new Date("2026-12-14T09:30:00Z"))).toBe(510);
    expect(workedMinutes(null, null)).toBeNull();
  });
});
