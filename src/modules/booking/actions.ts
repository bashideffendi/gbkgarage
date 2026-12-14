"use server";

import { z } from "zod";
import { runAction, type ActionResult } from "@/lib/action";
import { audit } from "@/lib/audit";
import { formatDate, formatTime, wibDateKey } from "@/lib/date";
import { db } from "@/lib/db";
import { UserFacingError } from "@/lib/errors";
import { normalizePhone } from "@/lib/phone";
import { formatPlate, normalizePlate } from "@/lib/plate";
import { hitRateLimit } from "@/lib/rate-limit";
import { getClientIp, requirePermission } from "@/lib/session";
import { isTokenExpired, isTokenShape } from "@/lib/token";
import { isHumanFillTime } from "@/modules/order/service";
import { getDaySlots, getSchedule } from "./queries";
import {
  adminBookingSchema,
  bookingIdSchema,
  cancelBookingSchema,
  publicBookingSchema,
  rescheduleBookingSchema,
  slotsForDateSchema,
} from "./schema";
import {
  PUBLIC_BOOKING_LIMIT_PER_HOUR,
  SLOT_CHECK_MESSAGE,
  bookingTokenExpiry,
  canCustomerCancel,
  canMarkNoShow,
  canTransition,
  checkSlot,
  type BookingDay,
} from "./service";
import { deliverPush, notifyRoles } from "@/modules/notify/service";
import { assertDateOpen, insertBooking, lockSlotAndAssertCapacity, resolveServices, upsertCustomerVehicle } from "./store";

// Booking publik: honeypot + waktu isi + rate limit per IP (CLAUDE.md aturan 8). Aksi admin lewat runAction (aturan 5).

function fieldError(field: string, message: string) {
  return { ok: false as const, error: "Periksa lagi isian yang ditandai.", fieldErrors: { [field]: [message] } };
}

/** "Booking baru: AD 1234 XY, Sen 15 Des 09.00" (tanpa nomor HP, SPEC 8.1). */
function pushBody(plate: string, start: Date) {
  const [weekday = "", rest = ""] = formatDate(start).split(", ");
  return `${formatPlate(plate)}, ${weekday} ${rest.replace(/ \d{4}$/, "")} ${formatTime(start)}`;
}

export async function createBooking(input: unknown): Promise<ActionResult<{ token: string; code: string }>> {
  const parsed = publicBookingSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: "Periksa lagi isian yang ditandai.",
      fieldErrors: z.flattenError(parsed.error).fieldErrors as Record<string, string[] | undefined>,
    };
  }
  const data = parsed.data;
  if (data.website !== "" || !isHumanFillTime(data.startedAt)) {
    return { ok: false, error: "Booking belum bisa dikirim. Muat ulang halaman lalu coba lagi." };
  }

  try {
    const ip = await getClientIp();
    if (!(await hitRateLimit("booking", ip, PUBLIC_BOOKING_LIMIT_PER_HOUR, 3600))) {
      return { ok: false, error: "Terlalu banyak booking dari jaringan ini. Coba lagi dalam satu jam, atau hubungi bengkel lewat WhatsApp." };
    }
    const phone = normalizePhone(data.phone);
    const plate = normalizePlate(data.plate);
    if (!phone) return fieldError("phone", "Nomor HP belum benar.");
    if (!plate) return fieldError("plate", "Plat belum benar.");

    const schedule = await getSchedule();
    if (!schedule) return { ok: false, error: "Jadwal booking belum diatur bengkel. Hubungi bengkel lewat WhatsApp." };
    const now = new Date();
    const slot = checkSlot({ schedule, date: data.date, time: data.time, now });
    if (!slot.ok) return fieldError("time", SLOT_CHECK_MESSAGE[slot.reason]);

    const result = await db.$transaction(async (tx) => {
      await assertDateOpen(tx, data.date);
      const services = await resolveServices(tx, data.serviceIds);
      await lockSlotAndAssertCapacity(tx, { start: slot.start, schedule });
      const { customer, vehicleId } = await upsertCustomerVehicle(tx, {
        name: data.name,
        phone,
        plate,
        generation: data.generation,
        year: data.year ? Number(data.year) : null,
        source: "WEBSITE",
      });
      const booking = await insertBooking(tx, {
        customerId: customer.id,
        vehicleId,
        start: slot.start,
        slotMinutes: schedule.slotMinutes,
        serviceItemIds: services.map((s) => s.id),
        complaint: data.complaint || null,
        source: "WEBSITE",
        confirmed: false,
        now,
      });
      const note = await notifyRoles(tx, ["OWNER", "ADMIN"], {
        title: "Booking baru",
        body: pushBody(plate, slot.start),
        href: `/admin/booking?tanggal=${data.date}`,
      });
      await audit(tx, {
        actorId: null,
        action: "booking.create",
        entity: "booking",
        entityId: booking.id,
        diff: { code: booking.code, slotStart: slot.start.toISOString(), source: "WEBSITE", services: services.length },
        ip,
      });
      return { token: booking.token, code: booking.code, note };
    });
    await deliverPush(result.note);
    return { ok: true, data: { token: result.token, code: result.code } };
  } catch (error) {
    if (error instanceof UserFacingError) return { ok: false, error: error.message, fieldErrors: { time: [error.message] } };
    console.error("[booking]", error);
    return { ok: false, error: "Booking belum tersimpan karena gangguan di server. Coba lagi." };
  }
}

/** Pelanggan membatalkan dari /b/ sampai H-1 pukul 18.00 (SPEC 6.2). */
export async function cancelMyBooking(input: unknown): Promise<ActionResult<null>> {
  const parsed = z.object({ token: z.string().max(64) }).safeParse(input);
  const fail = { ok: false as const, error: "Booking ini tidak bisa dibatalkan dari link ini. Hubungi bengkel lewat WhatsApp." };
  if (!parsed.success || !isTokenShape(parsed.data.token)) return fail;
  try {
    const ip = await getClientIp();
    if (!(await hitRateLimit("booking-cancel", ip, 20, 3600))) return fail;
    const now = new Date();
    const done = await db.$transaction(async (tx) => {
      const booking = await tx.booking.findUnique({
        where: { token: parsed.data.token },
        select: { id: true, code: true, status: true, slotStart: true, tokenExpiresAt: true, vehicle: { select: { plate: true } } },
      });
      if (!booking || isTokenExpired(booking.tokenExpiresAt, now) || !canCustomerCancel(booking, now)) return false;
      await tx.booking.update({ where: { id: booking.id }, data: { status: "CANCELLED", cancelReason: "Dibatalkan pelanggan lewat link booking" } });
      const note = await notifyRoles(tx, ["OWNER", "ADMIN"], {
        title: `Booking ${booking.code} dibatalkan pelanggan`,
        body: pushBody(booking.vehicle.plate, booking.slotStart),
        href: `/admin/booking?tanggal=${wibDateKey(booking.slotStart)}`,
      });
      await audit(tx, { actorId: null, action: "booking.cancel_by_customer", entity: "booking", entityId: booking.id, diff: { status: [booking.status, "CANCELLED"] }, ip });
      return note;
    });
    if (!done) return fail;
    await deliverPush(done);
    return { ok: true, data: null };
  } catch (error) {
    console.error("[booking.cancel]", error);
    return { ok: false, error: "Pembatalan belum tersimpan karena gangguan di server. Coba lagi." };
  }
}

// ── Admin ──

async function loadForUpdate(tx: Parameters<Parameters<typeof db.$transaction>[0]>[0], id: string) {
  const booking = await tx.booking.findUnique({ where: { id }, select: { id: true, code: true, status: true, slotStart: true } });
  if (!booking) throw new UserFacingError("Booking tidak ditemukan. Muat ulang halaman.");
  return booking;
}

export async function confirmBooking(input: unknown) {
  return runAction({
    input,
    schema: bookingIdSchema,
    permission: "booking.write",
    run: async ({ tx, data }) => {
      const booking = await loadForUpdate(tx, data.id);
      if (!canTransition(booking.status, "CONFIRMED")) throw new UserFacingError("Booking ini sudah tidak menunggu konfirmasi.");
      await tx.booking.update({ where: { id: booking.id }, data: { status: "CONFIRMED", confirmedAt: new Date() } });
      return {
        result: { code: booking.code },
        audit: { action: "booking.confirm", entity: "booking", entityId: booking.id, diff: { status: [booking.status, "CONFIRMED"] } },
      };
    },
  });
}

export async function cancelBooking(input: unknown) {
  return runAction({
    input,
    schema: cancelBookingSchema,
    permission: "booking.write",
    run: async ({ tx, data }) => {
      const booking = await loadForUpdate(tx, data.id);
      if (!canTransition(booking.status, "CANCELLED")) throw new UserFacingError("Booking ini sudah tidak bisa dibatalkan.");
      await tx.booking.update({ where: { id: booking.id }, data: { status: "CANCELLED", cancelReason: data.reason } });
      return {
        result: { code: booking.code },
        audit: { action: "booking.cancel", entity: "booking", entityId: booking.id, diff: { status: [booking.status, "CANCELLED"], reason: data.reason } },
      };
    },
  });
}

export async function markNoShow(input: unknown) {
  return runAction({
    input,
    schema: bookingIdSchema,
    permission: "booking.write",
    run: async ({ tx, data }) => {
      const booking = await loadForUpdate(tx, data.id);
      if (!canMarkNoShow(booking, new Date())) throw new UserFacingError("Hanya booking terkonfirmasi yang jamnya sudah lewat yang bisa ditandai tidak datang.");
      await tx.booking.update({ where: { id: booking.id }, data: { status: "NO_SHOW" } });
      return {
        result: { code: booking.code },
        audit: { action: "booking.no_show", entity: "booking", entityId: booking.id, diff: { status: [booking.status, "NO_SHOW"] } },
      };
    },
  });
}

export async function rescheduleBooking(input: unknown) {
  return runAction({
    input,
    schema: rescheduleBookingSchema,
    permission: "booking.write",
    run: async ({ tx, data }) => {
      const schedule = await getSchedule();
      if (!schedule) throw new UserFacingError("Jadwal booking belum diatur di Pengaturan.");
      const booking = await loadForUpdate(tx, data.id);
      if (booking.status !== "PENDING" && booking.status !== "CONFIRMED") throw new UserFacingError("Booking ini sudah tidak bisa dijadwal ulang.");
      const slot = checkSlot({ schedule, date: data.date, time: data.time, now: new Date(), ignoreLead: true });
      if (!slot.ok) throw new UserFacingError(SLOT_CHECK_MESSAGE[slot.reason]);
      if (slot.start.getTime() === booking.slotStart.getTime()) throw new UserFacingError("Jadwal baru sama dengan jadwal sekarang.");
      await assertDateOpen(tx, data.date);
      await lockSlotAndAssertCapacity(tx, { start: slot.start, schedule, excludeBookingId: booking.id });
      await tx.booking.update({
        where: { id: booking.id },
        data: { slotStart: slot.start, slotMinutes: schedule.slotMinutes, tokenExpiresAt: bookingTokenExpiry(slot.start) },
      });
      return {
        result: { code: booking.code, date: data.date },
        audit: {
          action: "booking.reschedule",
          entity: "booking",
          entityId: booking.id,
          diff: { slotStart: [booking.slotStart.toISOString(), slot.start.toISOString()] },
        },
      };
    },
  });
}

/** Booking dari telepon/WA atau datang langsung: dibuat tim, langsung terkonfirmasi (SPEC 6.2). */
export async function createAdminBooking(input: unknown) {
  return runAction({
    input,
    schema: adminBookingSchema,
    permission: "booking.write",
    run: async ({ tx, data }) => {
      const schedule = await getSchedule();
      if (!schedule) throw new UserFacingError("Jadwal booking belum diatur di Pengaturan.");
      const phone = normalizePhone(data.phone);
      const plate = normalizePlate(data.plate);
      if (!phone || !plate) throw new UserFacingError("Nomor HP atau plat belum benar.");
      const now = new Date();
      const slot = checkSlot({ schedule, date: data.date, time: data.time, now, ignoreLead: true });
      if (!slot.ok) throw new UserFacingError(SLOT_CHECK_MESSAGE[slot.reason]);
      await assertDateOpen(tx, data.date);
      const services = await resolveServices(tx, data.serviceIds);
      await lockSlotAndAssertCapacity(tx, { start: slot.start, schedule });
      const { customer, vehicleId } = await upsertCustomerVehicle(tx, {
        name: data.name,
        phone,
        plate,
        generation: data.generation,
        year: data.year ? Number(data.year) : null,
        source: "OTHER",
      });
      const booking = await insertBooking(tx, {
        customerId: customer.id,
        vehicleId,
        start: slot.start,
        slotMinutes: schedule.slotMinutes,
        serviceItemIds: services.map((s) => s.id),
        complaint: data.complaint || null,
        source: "ADMIN",
        confirmed: true,
        now,
      });
      return {
        result: { id: booking.id, code: booking.code, date: data.date },
        audit: { action: "booking.create", entity: "booking", entityId: booking.id, diff: { code: booking.code, slotStart: slot.start.toISOString(), source: "ADMIN" } },
      };
    },
  });
}

/** Slot satu tanggal untuk dialog jadwal ulang / booking baru di admin. Hanya baca. */
export async function loadDaySlots(input: unknown): Promise<ActionResult<BookingDay | null>> {
  const parsed = slotsForDateSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Tanggal tidak valid." };
  try {
    const user = await requirePermission("booking.read");
    return { ok: true, data: await getDaySlots(user, parsed.data.date, { excludeBookingId: parsed.data.excludeBookingId }) };
  } catch (error) {
    console.error("[booking.slots]", error);
    return { ok: false, error: "Slot gagal dimuat. Coba lagi." };
  }
}
