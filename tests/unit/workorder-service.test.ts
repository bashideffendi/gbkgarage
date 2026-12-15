import { describe, expect, it } from "vitest";
import { checkWoTransition, nextStatuses, sinceLabel, woTokenExpiry } from "@/modules/workorder/service";
import { approvalSentence, decide, estimateTotals, itemsFromTemplate, DEFAULT_INSPECTION_TEMPLATE, sendBlocker, summarizeInspection } from "@/modules/inspection/service";

describe("transisi WO", () => {
  it("alur ringkas oleh mekanik yang ditugaskan: Antre → Dikerjakan → Siap Diambil (D121)", () => {
    expect(checkWoTransition("QUEUED", "IN_PROGRESS", "MEKANIK", { assigned: true }).ok).toBe(true);
    expect(checkWoTransition("IN_PROGRESS", "READY", "MEKANIK", { assigned: true }).ok).toBe(true);
    expect(checkWoTransition("IN_PROGRESS", "WAITING_PARTS", "MEKANIK", { assigned: true }).ok).toBe(true);
    // Periksa dulu tetap bisa dipilih.
    expect(checkWoTransition("QUEUED", "INSPECTING", "MEKANIK", { assigned: true }).ok).toBe(true);
    expect(checkWoTransition("INSPECTING", "IN_PROGRESS", "MEKANIK", { assigned: true }).ok).toBe(true);
  });
  it("tahap cek akhir tidak dipakai lagi, tapi WO lama di QC tetap bisa diteruskan", () => {
    expect(checkWoTransition("IN_PROGRESS", "QC", "OWNER", { assigned: false }).ok).toBe(false);
    expect(nextStatuses("QC", "MEKANIK", true)).toEqual(["READY", "IN_PROGRESS"]);
  });
  it("mekanik tidak boleh WO orang lain, menutup WO, atau batal", () => {
    expect(checkWoTransition("QUEUED", "IN_PROGRESS", "MEKANIK", { assigned: false }).ok).toBe(false);
    expect(checkWoTransition("READY", "DONE", "MEKANIK", { assigned: true }).ok).toBe(false);
    expect(checkWoTransition("QUEUED", "CANCELLED", "MEKANIK", { assigned: true }).ok).toBe(false);
  });
  it("lompatan tidak sah ditolak untuk semua peran", () => {
    expect(checkWoTransition("QUEUED", "READY", "OWNER", { assigned: false }).ok).toBe(false);
    expect(checkWoTransition("DONE", "CANCELLED", "OWNER", { assigned: false }).ok).toBe(false);
    expect(checkWoTransition("READY", "CANCELLED", "ADMIN", { assigned: false }).ok).toBe(false);
  });
  it("pemilik: pilihan dari Antre dan Dikerjakan", () => {
    expect(nextStatuses("QUEUED", "OWNER", false)).toEqual(["IN_PROGRESS", "INSPECTING", "CANCELLED"]);
    expect(nextStatuses("IN_PROGRESS", "OWNER", false)).toEqual(["READY", "WAITING_PARTS", "CANCELLED"]);
  });
  it("token berlaku 90 hari setelah selesai, label sejak", () => {
    expect(woTokenExpiry(new Date("2026-01-01T00:00:00Z")).toISOString()).toBe("2026-04-01T00:00:00.000Z");
    const now = new Date("2026-01-01T10:00:00Z");
    expect(sinceLabel(new Date("2026-01-01T09:48:00Z"), now)).toBe("12 mnt");
    expect(sinceLabel(new Date("2026-01-01T07:00:00Z"), now)).toBe("3 jam");
    expect(sinceLabel(new Date("2025-12-30T10:00:00Z"), now)).toBe("2 hari");
  });
});

describe("inspeksi & estimasi", () => {
  it("template menghasilkan item berurutan", () => {
    const items = itemsFromTemplate(DEFAULT_INSPECTION_TEMPLATE);
    expect(items[0]).toEqual({ group: "Mesin & Oli", label: "Oli Mesin", sortOrder: 0 });
    expect(items.map((i) => i.label)).toEqual(expect.arrayContaining(["Karet Support Shock Depan", "Engine Mounting"]));
    expect(new Set(items.map((i) => i.sortOrder)).size).toBe(items.length);
  });
  it("ringkasan hijau/kuning/merah", () => {
    expect(summarizeInspection([{ status: "OK" }, { status: "URGENT" }, { status: "ATTENTION" }, { status: "NOT_CHECKED" }])).toEqual({
      ok: 1,
      attention: 1,
      urgent: 1,
      notChecked: 1,
      total: 4,
    });
  });
  it("total estimasi dan yang disetujui", () => {
    const t = estimateTotals([
      { id: "a", qty: 2, unitPrice: 100_000, decision: "APPROVED" },
      { id: "b", qty: 1, unitPrice: 50_000, decision: "DECLINED" },
      { id: "c", qty: 1, unitPrice: null, decision: "PENDING" },
    ]);
    expect(t).toEqual({ total: 250_000, approved: 200_000, declined: 50_000, approvedCount: 1 });
  });
  it("tidak bisa kirim estimasi yang belum berharga", () => {
    expect(sendBlocker([])).toMatch(/minimal satu/);
    expect(sendBlocker([{ unitPrice: null, qty: 1 }])).toMatch(/belum diberi harga/);
    expect(sendBlocker([{ unitPrice: 1, qty: 1 }])).toBeNull();
  });
  it("keputusan: yang tidak dicentang DECLINED, id asing ditolak", () => {
    const r = decide(["a", "b"], ["a"]);
    expect(r.ok && [...r.decisions]).toEqual([
      ["a", "APPROVED"],
      ["b", "DECLINED"],
    ]);
    expect(decide(["a"], ["x"]).ok).toBe(false);
    expect(approvalSentence(3, "Rp1.250.000")).toBe("Setujui 3 pekerjaan senilai Rp1.250.000? Pekerjaan yang tidak dicentang tidak dikerjakan.");
  });
});
