// Logika SDM yang murni (SPEC 6.10, 7.10). Diuji di tests/unit/hr-service.test.ts.
// Tanggal memakai kunci WIB "YYYY-MM-DD"; periode [from, to) eksklusif.

import { addDays, type DateKey } from "@/modules/finance/service";

export const ATTENDANCE_STATUS_LABEL = { PRESENT: "Hadir", LEAVE: "Cuti", SICK: "Sakit", ABSENT: "Tidak hadir", OFF: "Libur" } as const;
export type AttendanceStatus = keyof typeof ATTENDANCE_STATUS_LABEL;
export const ATTENDANCE_TONE = { PRESENT: "ok", LEAVE: "info", SICK: "info", ABSENT: "urgent", OFF: "neutral" } as const;

/** Hari kerja di [from, to): hari yang buka menurut jadwal (index 0 = Minggu). */
export function workDays(from: DateKey, to: DateKey, openWeekdays: readonly boolean[]): DateKey[] {
  const out: DateKey[] = [];
  for (let d = from; d < to; d = addDays(d, 1)) {
    const wd = new Date(`${d}T00:00:00Z`).getUTCDay();
    if (openWeekdays[wd]) out.push(d);
  }
  return out;
}

export type PayrollInput = {
  baseSalary: number;
  /** Hari kerja sepanjang periode. */
  workDays: DateKey[];
  joinedAt: DateKey;
  /** Status absensi per tanggal yang tercatat. Hari kerja tanpa catatan dianggap masuk (bisa dikoreksi admin). */
  attendance: Record<DateKey, AttendanceStatus>;
  commission: number;
  bonus: number;
  advances: number;
};

/**
 * Gaji pokok prorata: hari kerja sejak mulai bekerja, dikurangi hari "Tidak hadir".
 * Cuti, sakit, dan libur yang dicatat tetap dibayar. Pembulatan ke rupiah terdekat.
 */
export function computePayroll(i: PayrollInput) {
  const total = i.workDays.length;
  const eligible = i.workDays.filter((d) => d >= i.joinedAt);
  const absent = eligible.filter((d) => i.attendance[d] === "ABSENT").length;
  const paidDays = eligible.length - absent;
  const base = total === 0 ? 0 : Math.round((i.baseSalary * paidDays) / total);
  const gross = base + i.commission + i.bonus;
  return { workDays: total, presentDays: paidDays, base, commission: i.commission, bonus: i.bonus, deductions: i.advances, gross, total: gross - i.advances };
}

export type CommissionLine = { amount: number; mechanicUserIds: string[] };

/** Komisi = bps × nilai baris jasa, dibagi rata antar mekanik WO (SPEC 6.10). Dibulatkan sekali di akhir. */
export function commissionFor(userId: string, bps: number, lines: CommissionLine[]): number {
  if (bps <= 0) return 0;
  let sum = 0;
  for (const l of lines) {
    if (l.amount <= 0 || l.mechanicUserIds.length === 0 || !l.mechanicUserIds.includes(userId)) continue;
    sum += (l.amount * bps) / 10_000 / l.mechanicUserIds.length;
  }
  return Math.round(sum);
}

/** "10%" ↔ 1000 bps. */
export function bpsToPercent(bps: number): string {
  return `${(bps / 100).toLocaleString("id-ID", { maximumFractionDigits: 2 })}%`;
}

/** Lama kerja hari ini dalam menit dari jam masuk/pulang. */
export function workedMinutes(checkIn: Date | null, checkOut: Date | null, now = new Date()): number | null {
  if (!checkIn) return null;
  const end = checkOut ?? now;
  return Math.max(0, Math.round((end.getTime() - checkIn.getTime()) / 60_000));
}
