import { db } from "@/lib/db";
import { startOfDayWib, wibDateKey, wibToUtc } from "@/lib/date";
import { assertCan, can, type AuthUser } from "@/lib/rbac";
import { isTokenExpired, isTokenShape } from "@/lib/token";
import { getSetting } from "@/modules/settings/queries";
import { SETTING_KEYS, scheduleSchema, type Schedule } from "@/modules/settings/schema";
import {
  ACTIVE_BOOKING_STATUSES,
  addDays,
  bookingWindow,
  buildCalendar,
  buildDay,
  canCustomerCancel,
  customerCancelDeadline,
  type BookingDay,
  type BookingStatus,
} from "./service";

// Query baca booking. Data kontak hanya untuk izin booking.read (OWNER/ADMIN), bukan MEKANIK.

export async function getSchedule(): Promise<Schedule | null> {
  return getSetting(SETTING_KEYS.schedule, scheduleSchema);
}

/** Hitungan booking aktif per jam mulai slot dalam rentang [from, to). */
async function slotCounts(from: Date, to: Date, excludeBookingId?: string): Promise<Map<string, number>> {
  const rows = await db.booking.groupBy({
    by: ["slotStart"],
    where: {
      slotStart: { gte: from, lt: to },
      status: { in: [...ACTIVE_BOOKING_STATUSES] },
      ...(excludeBookingId ? { id: { not: excludeBookingId } } : {}),
    },
    _count: { _all: true },
  });
  return new Map(rows.map((r) => [r.slotStart.toISOString(), r._count._all]));
}

async function blockedDates(fromKey: string, toKey: string): Promise<Map<string, string>> {
  const rows = await db.blockedDate.findMany({ where: { date: { gte: fromKey, lte: toKey } }, select: { date: true, reason: true }, take: 400 });
  return new Map(rows.map((r) => [r.date, r.reason]));
}

/** Kalender slot untuk formulir booking publik: satu query hitungan + satu query tanggal tutup. */
export async function getPublicCalendar(now = new Date()): Promise<{ schedule: Schedule; days: BookingDay[] } | null> {
  const schedule = await getSchedule();
  if (!schedule) return null;
  const { first, last } = bookingWindow(schedule, now);
  const [counts, blocked] = await Promise.all([
    slotCounts(startOfDayWib(now), wibToUtc(addDays(last, 1), "00:00")),
    blockedDates(first, last),
  ]);
  return { schedule, days: buildCalendar({ schedule, now, counts, blocked }) };
}

/** Slot satu tanggal untuk admin (jadwal ulang / booking baru). Admin boleh mengabaikan batas jam minimal. */
export async function getDaySlots(user: AuthUser, date: string, opts: { excludeBookingId?: string; now?: Date } = {}) {
  assertCan(user, "booking.read");
  const schedule = await getSchedule();
  if (!schedule) return null;
  const now = opts.now ?? new Date();
  const [counts, blocked] = await Promise.all([
    slotCounts(wibToUtc(date, "00:00"), wibToUtc(addDays(date, 1), "00:00"), opts.excludeBookingId),
    blockedDates(date, date),
  ]);
  return buildDay({ schedule, date, now, counts, blocked, ignoreLead: true });
}

export type PublicBooking = {
  id: string;
  code: string;
  status: BookingStatus;
  slotStart: Date;
  slotMinutes: number;
  plate: string;
  generation: string;
  customerName: string;
  complaint: string | null;
  services: Array<{ name: string }>;
  canCancel: boolean;
  cancelDeadline: Date;
  cancelReason: string | null;
};

/** Booking untuk /b/[token]. Token salah bentuk, tidak dikenal, atau kedaluwarsa → null (tampilan sama, SPEC 10.2). */
export async function getBookingByToken(token: string, now = new Date()): Promise<PublicBooking | null> {
  if (!isTokenShape(token)) return null;
  const booking = await db.booking.findUnique({
    where: { token },
    select: {
      id: true,
      code: true,
      status: true,
      slotStart: true,
      slotMinutes: true,
      tokenExpiresAt: true,
      complaint: true,
      cancelReason: true,
      serviceItemIds: true,
      customer: { select: { name: true } },
      vehicle: { select: { plate: true, generation: true } },
    },
  });
  if (!booking || isTokenExpired(booking.tokenExpiresAt, now)) return null;
  const services = await serviceNames(booking.serviceItemIds);
  return {
    id: booking.id,
    code: booking.code,
    status: booking.status,
    slotStart: booking.slotStart,
    slotMinutes: booking.slotMinutes,
    plate: booking.vehicle.plate,
    generation: booking.vehicle.generation,
    customerName: booking.customer.name,
    complaint: booking.complaint,
    services,
    canCancel: canCustomerCancel(booking, now),
    cancelDeadline: customerCancelDeadline(booking.slotStart),
    cancelReason: booking.cancelReason,
  };
}

async function serviceNames(ids: string[]): Promise<Array<{ name: string }>> {
  if (ids.length === 0) return [];
  const rows = await db.serviceItem.findMany({ where: { id: { in: ids } }, select: { id: true, name: true } });
  const byId = new Map(rows.map((r) => [r.id, r.name]));
  return ids.flatMap((id) => (byId.has(id) ? [{ name: byId.get(id)! }] : []));
}

export type AdminBooking = {
  id: string;
  code: string;
  token: string;
  status: BookingStatus;
  source: "WEBSITE" | "ADMIN";
  slotStart: Date;
  slotMinutes: number;
  complaint: string | null;
  cancelReason: string | null;
  createdAt: Date;
  confirmedAt: Date | null;
  services: string[];
  customer: { id: string; name: string; phone: string; waOptOut: boolean };
  vehicle: { plate: string; generation: string; year: number | null };
  waSent: string[];
};

/** Booking dalam rentang tanggal WIB [fromKey, toKey] untuk /admin/booking. */
export async function listBookings(user: AuthUser, fromKey: string, toKey: string): Promise<AdminBooking[]> {
  assertCan(user, "booking.read");
  const rows = await db.booking.findMany({
    where: { slotStart: { gte: wibToUtc(fromKey, "00:00"), lt: wibToUtc(addDays(toKey, 1), "00:00") } },
    orderBy: [{ slotStart: "asc" }, { createdAt: "asc" }],
    take: 500,
    select: {
      id: true,
      code: true,
      token: true,
      status: true,
      source: true,
      slotStart: true,
      slotMinutes: true,
      complaint: true,
      cancelReason: true,
      createdAt: true,
      confirmedAt: true,
      serviceItemIds: true,
      customer: { select: { id: true, name: true, phone: true, waOptOut: true } },
      vehicle: { select: { plate: true, generation: true, year: true } },
    },
  });
  return withNamesAndWa(rows);
}

/** Booking menunggu konfirmasi (semua tanggal mendatang), paling dekat dulu. */
export async function listPendingBookings(user: AuthUser, now = new Date()): Promise<AdminBooking[]> {
  assertCan(user, "booking.read");
  const rows = await db.booking.findMany({
    where: { status: "PENDING", slotStart: { gte: startOfDayWib(now) } },
    orderBy: { slotStart: "asc" },
    take: 50,
    select: {
      id: true,
      code: true,
      token: true,
      status: true,
      source: true,
      slotStart: true,
      slotMinutes: true,
      complaint: true,
      cancelReason: true,
      createdAt: true,
      confirmedAt: true,
      serviceItemIds: true,
      customer: { select: { id: true, name: true, phone: true, waOptOut: true } },
      vehicle: { select: { plate: true, generation: true, year: true } },
    },
  });
  return withNamesAndWa(rows);
}

type BookingRow = Omit<AdminBooking, "services" | "waSent"> & { serviceItemIds: string[] };

async function withNamesAndWa(rows: BookingRow[]): Promise<AdminBooking[]> {
  if (rows.length === 0) return [];
  const serviceIds = [...new Set(rows.flatMap((r) => r.serviceItemIds))];
  const [services, logs] = await Promise.all([
    serviceIds.length > 0 ? db.serviceItem.findMany({ where: { id: { in: serviceIds } }, select: { id: true, name: true } }) : [],
    db.waLog.findMany({
      where: { entity: "booking", entityId: { in: rows.map((r) => r.id) } },
      select: { entityId: true, templateKey: true },
      take: 2000,
    }),
  ]);
  const nameById = new Map(services.map((s) => [s.id, s.name]));
  const waByBooking = new Map<string, string[]>();
  for (const log of logs) {
    const list = waByBooking.get(log.entityId) ?? [];
    if (!list.includes(log.templateKey)) list.push(log.templateKey);
    waByBooking.set(log.entityId, list);
  }
  return rows.map(({ serviceItemIds, ...row }) => ({
    ...row,
    services: serviceItemIds.flatMap((id) => (nameById.has(id) ? [nameById.get(id)!] : [])),
    waSent: waByBooking.get(row.id) ?? [],
  }));
}

export type TodayBooking = {
  id: string;
  time: Date;
  status: BookingStatus;
  plate: string;
  generation: string;
  services: string[];
  complaint: string | null;
  /** Hanya untuk OWNER/ADMIN. MEKANIK tidak menerima nama pelanggan dari booking. */
  customerName: string | null;
};

/** Jadwal hari ini untuk halaman Hari Ini. Semua peran; nama pelanggan dibuang untuk MEKANIK. */
export async function listTodayBookings(user: AuthUser, now = new Date()): Promise<TodayBooking[]> {
  assertCan(user, "booking.today");
  const today = wibDateKey(now);
  const rows = await db.booking.findMany({
    where: {
      slotStart: { gte: wibToUtc(today, "00:00"), lt: wibToUtc(addDays(today, 1), "00:00") },
      status: { in: ["PENDING", "CONFIRMED", "CHECKED_IN", "NO_SHOW"] },
    },
    orderBy: { slotStart: "asc" },
    take: 100,
    select: {
      id: true,
      slotStart: true,
      status: true,
      complaint: true,
      serviceItemIds: true,
      customer: { select: { name: true } },
      vehicle: { select: { plate: true, generation: true } },
    },
  });
  const showContact = can(user.role, "booking.read");
  const serviceIds = [...new Set(rows.flatMap((r) => r.serviceItemIds))];
  const services = serviceIds.length > 0 ? await db.serviceItem.findMany({ where: { id: { in: serviceIds } }, select: { id: true, name: true } }) : [];
  const nameById = new Map(services.map((s) => [s.id, s.name]));
  return rows.map((r) => ({
    id: r.id,
    time: r.slotStart,
    status: r.status,
    plate: r.vehicle.plate,
    generation: r.vehicle.generation,
    services: r.serviceItemIds.flatMap((id) => (nameById.has(id) ? [nameById.get(id)!] : [])),
    complaint: r.complaint,
    customerName: showContact ? r.customer.name : null,
  }));
}

/** Hitungan untuk badge dan kartu Hari Ini. */
export async function countPendingBookings(user: AuthUser, now = new Date()): Promise<number> {
  assertCan(user, "booking.read");
  return db.booking.count({ where: { status: "PENDING", slotStart: { gte: startOfDayWib(now) } } });
}

/** Kapasitas per slot untuk tampilan admin (hari/minggu). */
export async function getAdminScheduleView(user: AuthUser, fromKey: string, toKey: string, now = new Date()) {
  assertCan(user, "booking.read");
  const schedule = await getSchedule();
  if (!schedule) return null;
  const [counts, blocked] = await Promise.all([
    slotCounts(wibToUtc(fromKey, "00:00"), wibToUtc(addDays(toKey, 1), "00:00")),
    blockedDates(fromKey, toKey),
  ]);
  const days: BookingDay[] = [];
  for (let date = fromKey; date <= toKey; date = addDays(date, 1)) {
    days.push(buildDay({ schedule, date, now, counts, blocked, ignoreLead: true }));
  }
  return { schedule, days };
}

/** Daftar H-1 (SPEC 9): booking besok yang belum dikirimi WA pengingat. */
export async function countTomorrowToRemind(user: AuthUser, now = new Date()): Promise<{ date: string; count: number }> {
  assertCan(user, "booking.read");
  const tomorrow = addDays(wibDateKey(now), 1);
  const rows = await db.booking.findMany({
    where: { status: { in: ["PENDING", "CONFIRMED"] }, slotStart: { gte: wibToUtc(tomorrow, "00:00"), lt: wibToUtc(addDays(tomorrow, 1), "00:00") } },
    select: { id: true },
    take: 200,
  });
  if (rows.length === 0) return { date: tomorrow, count: 0 };
  const reminded = await db.waLog.findMany({
    where: { entity: "booking", templateKey: "booking_reminder", entityId: { in: rows.map((r) => r.id) } },
    select: { entityId: true },
    distinct: ["entityId"],
  });
  return { date: tomorrow, count: rows.length - reminded.length };
}
