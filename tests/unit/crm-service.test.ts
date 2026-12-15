import { describe, expect, it } from "vitest";
import { averageRating, kmPerDay, nextServiceDue, normalizeTags, serviceIntervalText, shortName, shouldQueuePeriodic } from "@/modules/crm/service";

describe("perkiraan servis berikutnya", () => {
  it("tanpa riwayat odometer memakai waktu saja (6 bulan, tanggal dipertahankan)", () => {
    expect(nextServiceDue({ lastServiceDate: "2026-06-15", lastKm: 80_000, history: [] })).toEqual({ dueDate: "2026-12-15", basis: "time", estimatedKm: 90_000 });
    expect(serviceIntervalText()).toBe("6 bulan atau 10.000 km");
  });

  it("tanggal 31 dibatasi akhir bulan", () => {
    expect(nextServiceDue({ lastServiceDate: "2026-08-31", lastKm: null, history: [] }).dueDate).toBe("2027-02-28");
  });

  it("pemakaian tinggi → batas km tercapai lebih dulu", () => {
    // 100 km/hari → 10.000 km dalam 100 hari, lebih cepat dari 6 bulan.
    const history = [
      { date: "2026-01-01", km: 60_000 },
      { date: "2026-04-11", km: 70_000 },
    ];
    expect(kmPerDay(history)).toBe(100);
    expect(nextServiceDue({ lastServiceDate: "2026-04-11", lastKm: 70_000, history })).toEqual({ dueDate: "2026-07-20", basis: "km", estimatedKm: 80_000 });
  });

  it("pemakaian rendah → tetap 6 bulan, km diperkirakan", () => {
    const history = [
      { date: "2025-12-01", km: 50_000 },
      { date: "2026-06-01", km: 51_820 },
    ];
    const due = nextServiceDue({ lastServiceDate: "2026-06-01", lastKm: 51_820, history });
    expect(due.basis).toBe("time");
    expect(due.dueDate).toBe("2026-12-01");
    expect(due.estimatedKm).toBeGreaterThan(51_820);
  });

  it("riwayat tidak masuk akal (km turun / jarak < 7 hari) diabaikan", () => {
    expect(kmPerDay([{ date: "2026-01-01", km: 10_000 }])).toBeNull();
    expect(kmPerDay([{ date: "2026-01-01", km: 10_000 }, { date: "2026-01-03", km: 10_500 }])).toBeNull();
    expect(kmPerDay([{ date: "2026-01-01", km: 10_000 }, { date: "2026-03-01", km: 9_000 }])).toBeNull();
  });

  it("antrean berkala: 7 hari sebelum jatuh tempo, maksimal 60 hari terlambat", () => {
    expect(shouldQueuePeriodic("2026-12-21", "2026-12-14")).toBe(true);
    expect(shouldQueuePeriodic("2026-12-22", "2026-12-14")).toBe(false);
    expect(shouldQueuePeriodic("2026-10-15", "2026-12-14")).toBe(true);
    expect(shouldQueuePeriodic("2026-10-14", "2026-12-14")).toBe(false);
  });
});

describe("bantuan CRM", () => {
  it("nama singkat ulasan", () => {
    expect(shortName("budi santoso")).toBe("Budi S.");
    expect(shortName("  Sri  ")).toBe("Sri");
    expect(shortName("Agus Dwi Prasetyo")).toBe("Agus P.");
    expect(shortName("")).toBe("Pelanggan");
  });
  it("rata-rata rating", () => {
    expect(averageRating([])).toBeNull();
    expect(averageRating([5, 4, 4])).toBe(4.3);
  });
  it("tag dinormalisasi", () => {
    expect(normalizeTags([" Sirioners ", "sirioners", "", "VIP  langganan"])).toEqual(["Sirioners", "VIP langganan"]);
  });
});
