// Logika CRM yang murni (SPEC 6.9, 7.8). Diuji di tests/unit/crm-service.test.ts.
// Tanggal memakai kunci WIB "YYYY-MM-DD".

import { addDays, addMonths, daysBetween, type DateKey } from "@/modules/finance/service";

export type ServiceInterval = { months: number; km: number };
/** Anjuran resmi Daihatsu untuk Sirion: setiap 10.000 km atau 6 bulan, mana yang lebih dulu (D120). */
export const DEFAULT_SERVICE_INTERVAL: ServiceInterval = { months: 6, km: 10_000 };

/** "6 bulan atau 10.000 km" untuk teks di portal pelanggan. */
export function serviceIntervalText(interval: ServiceInterval = DEFAULT_SERVICE_INTERVAL): string {
  return `${interval.months} bulan atau ${interval.km.toLocaleString("id-ID")} km`;
}

export type OdometerPoint = { date: DateKey; km: number };

/** Rata-rata km per hari dari riwayat odometer (minimal 2 catatan berbeda hari & naik). null kalau tidak cukup. */
export function kmPerDay(history: OdometerPoint[]): number | null {
  const pts = [...history].filter((p) => p.km > 0).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.km - b.km));
  if (pts.length < 2) return null;
  const first = pts[0]!;
  const last = pts[pts.length - 1]!;
  const days = daysBetween(first.date, last.date);
  const km = last.km - first.km;
  if (days < 7 || km <= 0) return null;
  return km / days;
}

export type NextService = {
  dueDate: DateKey;
  /** "km" kalau batas kilometer tercapai lebih dulu dari batas waktu. */
  basis: "time" | "km";
  estimatedKm: number | null;
};

/**
 * Perkiraan servis berikutnya: interval waktu atau km, mana yang lebih dulu (SPEC 6.9).
 * Tanpa riwayat odometer yang cukup, hanya memakai waktu.
 */
export function nextServiceDue(input: { lastServiceDate: DateKey; lastKm: number | null; history: OdometerPoint[]; interval?: ServiceInterval }): NextService {
  const interval = input.interval ?? DEFAULT_SERVICE_INTERVAL;
  const byTime = addMonths(input.lastServiceDate, interval.months);
  // addMonths mengembalikan tanggal 1; pertahankan tanggalnya (dibatasi akhir bulan).
  const day = Number(input.lastServiceDate.slice(8, 10));
  const lastDayOfMonth = Number(addDays(addMonths(byTime, 1), -1).slice(8, 10));
  const timeDue = `${byTime.slice(0, 8)}${String(Math.min(day, lastDayOfMonth)).padStart(2, "0")}`;
  const rate = kmPerDay(input.history);
  if (rate === null || input.lastKm === null) return { dueDate: timeDue, basis: "time", estimatedKm: input.lastKm === null ? null : input.lastKm + interval.km };
  const kmDue = addDays(input.lastServiceDate, Math.ceil(interval.km / rate));
  if (kmDue < timeDue) return { dueDate: kmDue, basis: "km", estimatedKm: input.lastKm + interval.km };
  return { dueDate: timeDue, basis: "time", estimatedKm: Math.round(input.lastKm + rate * daysBetween(input.lastServiceDate, timeDue)) };
}

/** Pengingat berkala dibuat 7 hari sebelum jatuh tempo; yang sudah lewat > 60 hari tidak dibuat (masuk segmen "lama tidak datang"). */
export const PERIODIC_LEAD_DAYS = 7;
export const PERIODIC_STALE_DAYS = 60;
export function shouldQueuePeriodic(dueDate: DateKey, today: DateKey): boolean {
  return dueDate <= addDays(today, PERIODIC_LEAD_DAYS) && dueDate >= addDays(today, -PERIODIC_STALE_DAYS);
}

/** Tindak lanjut 3 hari setelah mobil diambil; pekerjaan tertunda 30 hari setelah estimasi ditolak. */
export const FOLLOW_UP_DAYS = 3;
export const DECLINED_DAYS = 30;
/** Cron yang terlewat beberapa hari masih menyusul sampai batas ini (idempoten lewat kunci unik). */
export const CATCH_UP_DAYS = 7;

export const SEGMENTS = [
  { key: "jatuh-tempo", label: "Jatuh tempo servis", description: "Pengingat servis berkala yang belum dikirim" },
  { key: "lama", label: "Tidak datang > 6 bulan", description: "Kunjungan terakhir lebih dari 6 bulan lalu" },
  { key: "tertunda", label: "Punya pekerjaan tertunda", description: "Menolak pekerjaan di estimasi 6 bulan terakhir dan belum kembali" },
  { key: "baru", label: "Pelanggan baru", description: "Kunjungan pertama dalam 30 hari terakhir" },
] as const;
export type SegmentKey = (typeof SEGMENTS)[number]["key"];
export function isSegmentKey(v: unknown): v is SegmentKey {
  return SEGMENTS.some((s) => s.key === v);
}

/** Nama singkat untuk ulasan publik: "Budi Santoso" → "Budi S.", "Sri" → "Sri". */
export function shortName(full: string): string {
  const parts = full.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "Pelanggan";
  const first = parts[0]!;
  const cap = (w: string) => w.charAt(0).toLocaleUpperCase("id-ID") + w.slice(1).toLocaleLowerCase("id-ID");
  if (parts.length === 1) return cap(first);
  return `${cap(first)} ${parts[parts.length - 1]!.charAt(0).toLocaleUpperCase("id-ID")}.`;
}

/** Rata-rata rating 1 desimal. */
export function averageRating(ratings: number[]): number | null {
  if (ratings.length === 0) return null;
  return Math.round((ratings.reduce((s, r) => s + r, 0) / ratings.length) * 10) / 10;
}

/** Tag: dipangkas, tanpa duplikat (abaikan besar-kecil), maks. 10. */
export function normalizeTags(input: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of input) {
    const t = raw.trim().replace(/\s+/g, " ").slice(0, 30);
    if (!t || seen.has(t.toLowerCase())) continue;
    seen.add(t.toLowerCase());
    out.push(t);
  }
  return out.slice(0, 10);
}

export const REMINDER_KIND_LABEL = { PERIODIC: "Servis berkala", FOLLOW_UP: "Tindak lanjut", DECLINED_WORK: "Pekerjaan tertunda" } as const;
export const REMINDER_STATUS_LABEL = { QUEUED: "Antre", SENT: "Terkirim", BOOKED: "Sudah booking", SKIPPED: "Dilewati" } as const;
export const REMINDER_TEMPLATE = { PERIODIC: "service_due", FOLLOW_UP: "follow_up", DECLINED_WORK: "declined_work" } as const;
export const REVIEW_STATUS_LABEL = { AWAITING: "Belum diisi", PENDING: "Menunggu moderasi", PUBLISHED: "Tayang", HIDDEN: "Disembunyikan" } as const;
