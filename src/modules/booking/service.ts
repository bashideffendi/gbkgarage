import { wibDateKey, wibToUtc } from "@/lib/date";
import type { Schedule } from "@/modules/settings/schema";

// Mesin slot booking dan aturan status (SPEC 6.2). Murni, tanpa DB, supaya mudah diuji.

export const BOOKING_STATUSES = ["PENDING", "CONFIRMED", "CHECKED_IN", "CANCELLED", "NO_SHOW"] as const;
export type BookingStatus = (typeof BOOKING_STATUSES)[number];

/** Status yang memakai kapasitas slot. */
export const ACTIVE_BOOKING_STATUSES = ["PENDING", "CONFIRMED"] as const satisfies readonly BookingStatus[];

/** Link /b/ berlaku sampai 7 hari setelah jadwal (SPEC 4.2). */
export const BOOKING_LINK_DAYS_AFTER_SLOT = 7;
/** Booking publik: 5 permintaan per IP per jam (SPEC 7.2). */
export const PUBLIC_BOOKING_LIMIT_PER_HOUR = 5;
export const MAX_SERVICES_PER_BOOKING = 8;

const DAY_MS = 24 * 60 * 60 * 1000;

const TRANSITIONS: Record<BookingStatus, readonly BookingStatus[]> = {
  PENDING: ["CONFIRMED", "CANCELLED"],
  CONFIRMED: ["CHECKED_IN", "CANCELLED", "NO_SHOW"],
  CHECKED_IN: [],
  CANCELLED: [],
  NO_SHOW: [],
};

export function canTransition(from: BookingStatus, to: BookingStatus): boolean {
  return TRANSITIONS[from].includes(to);
}

export function isActiveBooking(status: BookingStatus): boolean {
  return (ACTIVE_BOOKING_STATUSES as readonly BookingStatus[]).includes(status);
}

function toMinutes(hhmm: string): number {
  const [h = "0", m = "0"] = hhmm.split(":");
  return Number(h) * 60 + Number(m);
}

function toHhmm(minutes: number): string {
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}

/** 0 = Minggu … 6 = Sabtu, untuk tanggal WIB "YYYY-MM-DD". */
export function weekdayOf(dateKey: string): number {
  return new Date(`${dateKey}T00:00:00.000Z`).getUTCDay();
}

/** Tambah n hari ke kunci tanggal. */
export function addDays(dateKey: string, days: number): string {
  return new Date(Date.parse(`${dateKey}T00:00:00.000Z`) + days * DAY_MS).toISOString().slice(0, 10);
}

export function isDateKey(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00.000Z`)) && addDays(value, 0) === value;
}

/**
 * Jam mulai slot untuk satu tanggal: mulai dari jam buka, tiap `slotMinutes`.
 * Slot harus selesai sebelum/tepat jam tutup dan tidak boleh bertabrakan dengan jam istirahat.
 * Kalau slot bertabrakan dengan istirahat, slot berikutnya dimulai tepat setelah istirahat selesai.
 */
export function daySlotTimes(schedule: Schedule, dateKey: string): string[] {
  const day = schedule.days[weekdayOf(dateKey)];
  if (!day?.open || !day.close) return [];
  const open = toMinutes(day.open);
  const close = toMinutes(day.close);
  const breaks = day.breaks.map((b) => ({ start: toMinutes(b.start), end: toMinutes(b.end) })).sort((a, b) => a.start - b.start);
  const length = schedule.slotMinutes;
  const times: string[] = [];
  let start = open;
  while (start + length <= close) {
    const clash = breaks.find((b) => start < b.end && start + length > b.start);
    if (clash) {
      start = clash.end;
      continue;
    }
    times.push(toHhmm(start));
    start += length;
  }
  return times;
}

/** Tanggal yang bisa dipilih: hari ini (WIB) sampai `maxDaysAhead` hari ke depan. */
export function bookingWindow(schedule: Schedule, now: Date): { first: string; last: string } {
  const first = wibDateKey(now);
  return { first, last: addDays(first, schedule.maxDaysAhead) };
}

export type SlotState = "available" | "full" | "past";

export type DaySlot = { time: string; start: Date; booked: number; remaining: number; state: SlotState };

export type BookingDay = {
  date: string;
  /** Tutup: hari libur mingguan atau tanggal di BlockedDate. */
  closed: boolean;
  closedReason: string | null;
  slots: DaySlot[];
};

/** Hitungan booking aktif per slot, kuncinya ISO string waktu mulai (UTC). */
export type SlotCounts = ReadonlyMap<string, number>;

export function buildDay(opts: {
  schedule: Schedule;
  date: string;
  now: Date;
  counts: SlotCounts;
  blocked?: ReadonlyMap<string, string>;
  /** Admin boleh mengabaikan batas minimal jam ke depan. */
  ignoreLead?: boolean;
}): BookingDay {
  const { schedule, date, now, counts } = opts;
  const blockedReason = opts.blocked?.get(date) ?? null;
  const times = daySlotTimes(schedule, date);
  if (blockedReason !== null || times.length === 0) {
    return { date, closed: true, closedReason: blockedReason, slots: [] };
  }
  const earliest = now.getTime() + (opts.ignoreLead ? 0 : schedule.minLeadMinutes * 60_000);
  const slots = times.map((time): DaySlot => {
    const start = wibToUtc(date, time);
    const booked = counts.get(start.toISOString()) ?? 0;
    const remaining = Math.max(0, schedule.capacityPerSlot - booked);
    const state: SlotState = start.getTime() < earliest ? "past" : remaining === 0 ? "full" : "available";
    return { time, start, booked, remaining, state };
  });
  return { date, closed: false, closedReason: null, slots };
}

/** Semua tanggal di jendela booking beserta slotnya. */
export function buildCalendar(opts: { schedule: Schedule; now: Date; counts: SlotCounts; blocked?: ReadonlyMap<string, string> }): BookingDay[] {
  const { first, last } = bookingWindow(opts.schedule, opts.now);
  const days: BookingDay[] = [];
  for (let date = first; date <= last; date = addDays(date, 1)) {
    days.push(buildDay({ ...opts, date }));
  }
  return days;
}

export type SlotCheck =
  | { ok: true; start: Date }
  | { ok: false; reason: "not_a_slot" | "closed" | "too_soon" | "too_far" };

/**
 * Validasi pilihan tanggal + jam dari formulir (tanpa kapasitas; kapasitas dicek di transaksi berkunci).
 * Publik wajib menghormati batas minimal jam ke depan; admin boleh mengabaikannya.
 */
export function checkSlot(opts: {
  schedule: Schedule;
  date: string;
  time: string;
  now: Date;
  blocked?: ReadonlyMap<string, string>;
  ignoreLead?: boolean;
}): SlotCheck {
  const { schedule, date, time, now } = opts;
  if (!isDateKey(date)) return { ok: false, reason: "not_a_slot" };
  if (opts.blocked?.has(date)) return { ok: false, reason: "closed" };
  const times = daySlotTimes(schedule, date);
  if (times.length === 0) return { ok: false, reason: "closed" };
  if (!times.includes(time)) return { ok: false, reason: "not_a_slot" };
  const { last } = bookingWindow(schedule, now);
  if (date > last) return { ok: false, reason: "too_far" };
  const start = wibToUtc(date, time);
  const earliest = now.getTime() + (opts.ignoreLead ? 0 : schedule.minLeadMinutes * 60_000);
  if (start.getTime() < earliest) return { ok: false, reason: "too_soon" };
  return { ok: true, start };
}

export const SLOT_CHECK_MESSAGE: Record<Exclude<SlotCheck, { ok: true }>["reason"], string> = {
  not_a_slot: "Jam ini bukan jam booking. Pilih jam dari daftar.",
  closed: "Bengkel tutup di tanggal ini. Pilih tanggal lain.",
  too_soon: "Jam ini sudah terlalu dekat. Pilih jam lain.",
  too_far: "Tanggal ini terlalu jauh. Pilih tanggal yang lebih dekat.",
};

/** Kunci untuk pg_advisory_xact_lock: satu kunci per jam mulai slot. */
export function slotLockKey(start: Date): string {
  return `booking-slot:${start.toISOString()}`;
}

export function bookingTokenExpiry(slotStart: Date): Date {
  return new Date(slotStart.getTime() + BOOKING_LINK_DAYS_AFTER_SLOT * DAY_MS);
}

/** Pelanggan bisa membatalkan sendiri sampai H-1 pukul 18.00 WIB (SPEC 6.2). */
export function customerCancelDeadline(slotStart: Date): Date {
  return wibToUtc(addDays(wibDateKey(slotStart), -1), "18:00");
}

export function canCustomerCancel(booking: { status: BookingStatus; slotStart: Date }, now: Date): boolean {
  return isActiveBooking(booking.status) && now.getTime() < customerCancelDeadline(booking.slotStart).getTime();
}

/** "Tidak datang" hanya masuk akal setelah jam booking lewat. */
export function canMarkNoShow(booking: { status: BookingStatus; slotStart: Date }, now: Date): boolean {
  return booking.status === "CONFIRMED" && now.getTime() >= booking.slotStart.getTime();
}

/** Nama singkat untuk tampilan publik/push: "Budi Santoso" → "Budi S.". */
export function shortName(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length <= 1) return parts[0] ?? "";
  return `${parts[0]} ${(parts[1] ?? "").charAt(0).toUpperCase()}.`;
}

function icsDate(date: Date): string {
  return date.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}

function icsText(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
}

/** File kalender (.ics) untuk tombol "Tambah ke kalender" di /b/. */
export function buildIcs(opts: {
  uid: string;
  start: Date;
  minutes: number;
  title: string;
  description: string;
  location: string;
  url: string;
  now?: Date;
}): string {
  const end = new Date(opts.start.getTime() + opts.minutes * 60_000);
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//GBK Garage//Booking//ID",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${opts.uid}`,
    `DTSTAMP:${icsDate(opts.now ?? new Date())}`,
    `DTSTART:${icsDate(opts.start)}`,
    `DTEND:${icsDate(end)}`,
    `SUMMARY:${icsText(opts.title)}`,
    `DESCRIPTION:${icsText(opts.description)}`,
    `LOCATION:${icsText(opts.location)}`,
    `URL:${opts.url}`,
    "BEGIN:VALARM",
    "TRIGGER:-PT2H",
    "ACTION:DISPLAY",
    `DESCRIPTION:${icsText(opts.title)}`,
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  return `${lines.join("\r\n")}\r\n`;
}

const DAY_NAMES = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];

/** Jam tutup hari ini ("16.00"), atau null kalau hari ini tutup. */
export function closingTimeOn(schedule: Schedule, dateKey: string): string | null {
  const day = schedule.days[weekdayOf(dateKey)];
  return day?.open && day.close ? day.close.replace(":", ".") : null;
}

/** Ringkasan jam buka, mis. "Senin–Jumat 08.00–16.00, Sabtu 08.00–14.00". Hari berurutan dengan jam sama digabung. */
export function openingHoursText(schedule: Schedule): string {
  const order = [1, 2, 3, 4, 5, 6, 0];
  const groups: Array<{ from: number; to: number; hours: string }> = [];
  for (const d of order) {
    const day = schedule.days[d];
    if (!day?.open || !day.close) continue;
    const hours = `${day.open.replace(":", ".")}–${day.close.replace(":", ".")}`;
    const last = groups[groups.length - 1];
    if (last && last.hours === hours && order.indexOf(d) === order.indexOf(last.to) + 1) last.to = d;
    else groups.push({ from: d, to: d, hours });
  }
  if (groups.length === 0) return "sedang tutup";
  return groups.map((g) => `${DAY_NAMES[g.from]}${g.from !== g.to ? `–${DAY_NAMES[g.to]}` : ""} ${g.hours}`).join(", ");
}
