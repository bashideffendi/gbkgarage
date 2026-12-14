import { UserFacingError } from "@/lib/errors";
import type { Tx } from "@/lib/db";
import { nextDocNumber } from "@/lib/doc-number";
import { generateToken } from "@/lib/token";
import type { Schedule } from "@/modules/settings/schema";
import { ACTIVE_BOOKING_STATUSES, bookingTokenExpiry, slotLockKey } from "./service";

// Langkah DB booking yang dipakai bersama action publik dan admin. Selalu dipanggil di dalam transaksi.

export const SLOT_TAKEN_MESSAGE = "Slot ini baru saja terisi. Pilih jam lain.";

/**
 * Kunci slot sampai transaksi selesai (SPEC 6.2), lalu hitung ulang kapasitas.
 * Dua permintaan bersamaan untuk sisa 1 kapasitas: yang kedua menunggu kunci, lalu melihat slot sudah penuh.
 */
export async function lockSlotAndAssertCapacity(tx: Tx, opts: { start: Date; schedule: Schedule; excludeBookingId?: string }) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${slotLockKey(opts.start)}))`;
  const used = await tx.booking.count({
    where: {
      slotStart: opts.start,
      status: { in: [...ACTIVE_BOOKING_STATUSES] },
      ...(opts.excludeBookingId ? { id: { not: opts.excludeBookingId } } : {}),
    },
  });
  if (used >= opts.schedule.capacityPerSlot) throw new UserFacingError(SLOT_TAKEN_MESSAGE);
}

export async function assertDateOpen(tx: Tx, date: string) {
  const blocked = await tx.blockedDate.findUnique({ where: { date }, select: { reason: true } });
  if (blocked) throw new UserFacingError("Bengkel tutup di tanggal ini. Pilih tanggal lain.");
}

/** Jasa yang dipilih harus aktif. Urutan pilihan pelanggan dipertahankan, duplikat dibuang. */
export async function resolveServices(tx: Tx, ids: string[]) {
  const unique = [...new Set(ids)];
  if (unique.length === 0) return [];
  const rows = await tx.serviceItem.findMany({ where: { id: { in: unique }, active: true }, select: { id: true, name: true, durationMin: true } });
  if (rows.length !== unique.length) throw new UserFacingError("Ada layanan yang sudah tidak tersedia. Muat ulang halaman lalu pilih lagi.");
  const byId = new Map(rows.map((r) => [r.id, r]));
  return unique.map((id) => byId.get(id)!);
}

/**
 * Cocokkan pelanggan berdasarkan nomor HP dan kendaraan berdasarkan plat (SPEC 6.1).
 * Data yang sudah ada tidak ditimpa dari formulir publik; tim merapikannya di admin.
 */
export async function upsertCustomerVehicle(
  tx: Tx,
  input: { name: string; phone: string; plate: string; generation: string; year: number | null; source: "WEBSITE" | "OTHER" },
) {
  const customer = await tx.customer.upsert({
    where: { phone: input.phone },
    update: {},
    create: { name: input.name, phone: input.phone, source: input.source === "WEBSITE" ? "WEBSITE" : "OTHER", cardToken: generateToken() },
    select: { id: true, name: true },
  });
  const existing = await tx.vehicle.findUnique({ where: { plate: input.plate }, select: { id: true, year: true } });
  if (existing) {
    if (existing.year === null && input.year !== null) await tx.vehicle.update({ where: { id: existing.id }, data: { year: input.year } });
    return { customer, vehicleId: existing.id };
  }
  const vehicle = await tx.vehicle.create({
    data: { customerId: customer.id, plate: input.plate, generation: input.generation, year: input.year },
    select: { id: true },
  });
  return { customer, vehicleId: vehicle.id };
}

export async function insertBooking(
  tx: Tx,
  input: {
    customerId: string;
    vehicleId: string;
    start: Date;
    slotMinutes: number;
    serviceItemIds: string[];
    complaint: string | null;
    source: "WEBSITE" | "ADMIN";
    confirmed: boolean;
    now: Date;
  },
) {
  const code = await nextDocNumber(tx, "B", input.now);
  const token = generateToken();
  const booking = await tx.booking.create({
    data: {
      code,
      token,
      tokenExpiresAt: bookingTokenExpiry(input.start),
      customerId: input.customerId,
      vehicleId: input.vehicleId,
      slotStart: input.start,
      slotMinutes: input.slotMinutes,
      serviceItemIds: input.serviceItemIds,
      complaint: input.complaint,
      source: input.source,
      status: input.confirmed ? "CONFIRMED" : "PENDING",
      confirmedAt: input.confirmed ? input.now : null,
    },
    select: { id: true, code: true, token: true },
  });
  return booking;
}

/** Notifikasi dashboard untuk OWNER + ADMIN aktif (satu baris per penerima, DECISIONS D6). */
export async function notifyStaff(tx: Tx, note: { title: string; body: string; href: string | null }) {
  const staff = await tx.user.findMany({ where: { active: true, role: { in: ["OWNER", "ADMIN"] } }, select: { id: true }, take: 20 });
  if (staff.length === 0) return;
  await tx.notification.createMany({ data: staff.map((u) => ({ userId: u.id, ...note })) });
}
