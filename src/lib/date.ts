import { formatDistanceStrict } from "date-fns";
import { id as localeId } from "date-fns/locale";
export { formatDuration } from "./duration";

// Waktu disimpan UTC, ditampilkan WIB. Indonesia tidak memakai DST, jadi WIB selalu UTC+7.
export const TIME_ZONE = "Asia/Jakarta";
const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;

const partsFormatter = new Intl.DateTimeFormat("id-ID", {
  timeZone: TIME_ZONE,
  weekday: "short",
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

const longMonthFormatter = new Intl.DateTimeFormat("id-ID", { timeZone: TIME_ZONE, month: "long" });

function parts(date: Date) {
  const map: Record<string, string> = {};
  for (const p of partsFormatter.formatToParts(date)) map[p.type] = p.value;
  return {
    weekday: map.weekday ?? "",
    day: map.day ?? "",
    month: (map.month ?? "").replace(/\.$/, ""),
    year: map.year ?? "",
    hour: map.hour ?? "",
    minute: map.minute ?? "",
  };
}

/** "Sen, 15 Des 2026" */
export function formatDate(date: Date): string {
  const p = parts(date);
  return `${p.weekday}, ${p.day} ${p.month} ${p.year}`;
}

/** "15 Des 2026" (tanpa hari, untuk tabel dan rentang) */
export function formatDateShort(date: Date): string {
  const p = parts(date);
  return `${p.day} ${p.month} ${p.year}`;
}

/** "15 Desember 2026" */
export function formatDateLong(date: Date): string {
  const p = parts(date);
  return `${p.day} ${longMonthFormatter.format(date)} ${p.year}`;
}

/** "09.00" */
export function formatTime(date: Date): string {
  const p = parts(date);
  return `${p.hour}.${p.minute}`;
}

/** "Sen, 15 Des 2026 · 09.00 WIB" */
export function formatDateTime(date: Date): string {
  return `${formatDate(date)} · ${formatTime(date)} WIB`;
}

/** Rentang dengan tanda hubung berspasi: "1 Des 2026 - 31 Des 2026" */
export function formatDateRange(start: Date, end: Date): string {
  return `${formatDateShort(start)} - ${formatDateShort(end)}`;
}

/** "3 menit yang lalu" */
export function formatRelative(date: Date, now: Date = new Date()): string {
  return formatDistanceStrict(date, now, { addSuffix: true, locale: localeId });
}

/** Kunci tanggal WIB "2026-12-15" dari sebuah instant. */
export function wibDateKey(date: Date): string {
  return new Date(date.getTime() + WIB_OFFSET_MS).toISOString().slice(0, 10);
}

/** Instant UTC untuk pukul 00.00 WIB pada hari yang sama dengan `date` (menurut WIB). */
export function startOfDayWib(date: Date): Date {
  const key = wibDateKey(date);
  return new Date(Date.parse(`${key}T00:00:00.000Z`) - WIB_OFFSET_MS);
}

/** Instant UTC dari tanggal + jam WIB, mis. ("2026-12-15", "09:00"). */
export function wibToUtc(dateKey: string, time: string): Date {
  return new Date(Date.parse(`${dateKey}T${time}:00.000Z`) - WIB_OFFSET_MS);
}

/** Nilai input datetime-local dalam WIB: "2026-12-15T09:00". */
export function wibDateTimeInput(date: Date): string {
  return new Date(date.getTime() + WIB_OFFSET_MS).toISOString().slice(0, 16);
}
