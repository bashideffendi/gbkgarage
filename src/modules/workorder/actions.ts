"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { runAction, type ActionResult } from "@/lib/action";
import type { Tx } from "@/lib/db";
import { UserFacingError } from "@/lib/errors";
import { normalizePhone } from "@/lib/phone";
import { formatPlate, normalizePlate } from "@/lib/plate";
import { commitReservations, release } from "@/lib/stock";
import { generateToken } from "@/lib/token";
import { nextDocNumber } from "@/lib/doc-number";
import { wibToUtc } from "@/lib/date";
import { can, type AuthUser } from "@/lib/rbac";
import { upsertCustomerVehicle } from "@/modules/booking/store";
import { ensureInspection, reserveMissingParts } from "@/modules/inspection/store";
import { notifyRoles, notifyUsers, type Note } from "@/modules/notify/service";
import { assignSchema, changeStatusSchema, checkInBookingSchema, noteSchema, pickPartSchema, promisedSchema, walkInSchema } from "./schema";
import { checkWoTransition, woTokenExpiry, type WoStatus } from "./service";
import { addWoEvent, loadWoForUser, lockWo } from "./store";
import { findWoIdByCode } from "./queries";
import { getCurrentUser } from "@/lib/session";

// Aksi work order (SPEC 6.3). Semua lewat runAction: Zod → izin → transaksi → audit.

function toPromised(value: string): Date | null {
  if (!value) return null;
  const [date, time] = value.split("T") as [string, string];
  return wibToUtc(date, time);
}

async function validMechanics(tx: Tx, ids: string[]) {
  if (ids.length === 0) return [];
  const users = await tx.user.findMany({ where: { id: { in: ids }, active: true }, select: { id: true } });
  if (users.length !== new Set(ids).size) throw new UserFacingError("Ada mekanik yang tidak aktif. Muat ulang halaman.");
  return users.map((u) => u.id);
}

async function assertNoActiveWo(tx: Tx, vehicleId: string) {
  const active = await tx.workOrder.findFirst({
    where: { vehicleId, status: { notIn: ["DONE", "CANCELLED"] } },
    select: { code: true },
  });
  if (active) throw new UserFacingError(`Mobil ini masih punya WO aktif (${active.code}).`);
}

async function createWo(
  tx: Tx,
  input: { customerId: string; vehicleId: string; odometer: number; complaint: string; promisedAt: Date | null; mechanicIds: string[]; user: AuthUser; plate: string },
) {
  await assertNoActiveWo(tx, input.vehicleId);
  const now = new Date();
  const code = await nextDocNumber(tx, "W", now);
  const wo = await tx.workOrder.create({
    data: {
      code,
      token: generateToken(),
      customerId: input.customerId,
      vehicleId: input.vehicleId,
      odometerIn: input.odometer,
      complaint: input.complaint,
      promisedAt: input.promisedAt,
      createdById: input.user.id,
      mechanics: { create: input.mechanicIds.map((userId) => ({ userId })) },
    },
    select: { id: true, code: true, token: true },
  });
  const vehicle = await tx.vehicle.findUnique({ where: { id: input.vehicleId }, select: { lastOdometer: true } });
  if (!vehicle?.lastOdometer || input.odometer >= vehicle.lastOdometer) {
    await tx.vehicle.update({ where: { id: input.vehicleId }, data: { lastOdometer: input.odometer } });
  }
  await addWoEvent(tx, { workOrderId: wo.id, type: "STATUS", toStatus: "QUEUED", actorId: input.user.id, isPublic: true, note: "Mobil diterima di bengkel." });
  const push =
    input.mechanicIds.length > 0
      ? await notifyUsers(tx, input.mechanicIds, { title: "WO baru", body: `${formatPlate(input.plate)} ditugaskan ke kamu`, href: `/admin/mekanik/wo/${wo.id}` })
      : null;
  return { wo, push };
}

export async function checkInFromBooking(input: unknown): Promise<ActionResult<{ id: string; code: string }>> {
  const res = await runAction({
    input,
    schema: checkInBookingSchema,
    permission: "wo.manage",
    run: async ({ tx, data, user }) => {
      const booking = await tx.booking.findUnique({
        where: { id: data.bookingId },
        select: { id: true, code: true, status: true, customerId: true, vehicleId: true, vehicle: { select: { plate: true } } },
      });
      if (!booking) throw new UserFacingError("Booking tidak ditemukan.");
      if (booking.status !== "PENDING" && booking.status !== "CONFIRMED") throw new UserFacingError("Booking ini sudah tidak bisa di-check-in.");
      const mechanicIds = await validMechanics(tx, data.mechanicIds);
      const { wo, push } = await createWo(tx, {
        customerId: booking.customerId,
        vehicleId: booking.vehicleId,
        odometer: data.odometer,
        complaint: data.complaint,
        promisedAt: toPromised(data.promisedAt),
        mechanicIds,
        user,
        plate: booking.vehicle.plate,
      });
      await tx.booking.update({ where: { id: booking.id }, data: { status: "CHECKED_IN", workOrderId: wo.id } });
      return {
        result: { id: wo.id, code: wo.code },
        audit: { action: "workorder.checkin", entity: "workorder", entityId: wo.id, diff: { booking: booking.code, code: wo.code } },
        push,
      };
    },
  });
  if (res.ok) revalidateWo();
  return res;
}

export async function checkInWalkIn(input: unknown): Promise<ActionResult<{ id: string; code: string }>> {
  const res = await runAction({
    input,
    schema: walkInSchema,
    permission: "wo.manage",
    run: async ({ tx, data, user }) => {
      const phone = normalizePhone(data.phone);
      const plate = normalizePlate(data.plate);
      if (!phone || !plate) throw new UserFacingError("Nomor HP atau plat belum benar.");
      const { customer, vehicleId } = await upsertCustomerVehicle(tx, {
        name: data.name,
        phone,
        plate,
        generation: data.generation,
        year: data.year ? Number(data.year) : null,
        source: "OTHER",
      });
      const mechanicIds = await validMechanics(tx, data.mechanicIds);
      const { wo, push } = await createWo(tx, {
        customerId: customer.id,
        vehicleId,
        odometer: data.odometer,
        complaint: data.complaint,
        promisedAt: toPromised(data.promisedAt),
        mechanicIds,
        user,
        plate,
      });
      return {
        result: { id: wo.id, code: wo.code },
        audit: { action: "workorder.walkin", entity: "workorder", entityId: wo.id, diff: { code: wo.code, plate } },
        push,
      };
    },
  });
  if (res.ok) revalidateWo();
  return res;
}

export async function assignMechanics(input: unknown): Promise<ActionResult<null>> {
  const res = await runAction({
    input,
    schema: assignSchema,
    permission: "wo.manage",
    run: async ({ tx, data, user }) => {
      const wo = await loadWoForUser(tx, data.workOrderId, user);
      const ids = await validMechanics(tx, data.userIds);
      const before = wo.mechanics.map((m) => m.userId);
      await tx.workOrderMechanic.deleteMany({ where: { workOrderId: wo.id } });
      if (ids.length > 0) await tx.workOrderMechanic.createMany({ data: ids.map((userId) => ({ workOrderId: wo.id, userId })) });
      const added = ids.filter((id) => !before.includes(id));
      const vehicle = await tx.vehicle.findUnique({ where: { id: wo.vehicleId }, select: { plate: true } });
      const push =
        added.length > 0
          ? await notifyUsers(tx, added, { title: "WO ditugaskan", body: `${formatPlate(vehicle?.plate ?? "")} ditugaskan ke kamu`, href: `/admin/mekanik/wo/${wo.id}` })
          : null;
      return { result: null, audit: { action: "workorder.assign", entity: "workorder", entityId: wo.id, diff: { before, after: ids } }, push };
    },
  });
  if (res.ok) revalidateWo();
  return res;
}

export async function changeWoStatus(input: unknown): Promise<ActionResult<{ status: WoStatus }>> {
  const res = await runAction({
    input,
    schema: changeStatusSchema,
    permission: "wo.work",
    run: async ({ tx, data, user }) => {
      await lockWo(tx, data.workOrderId);
      const wo = await loadWoForUser(tx, data.workOrderId, user);
      const from = wo.status as WoStatus;
      const check = checkWoTransition(from, data.to, user.role, { assigned: wo.assigned });
      if (!check.ok) throw new UserFacingError(check.reason);
      if (data.to === "DONE") await assertCanFinish(tx, wo.id);

      const now = new Date();
      const patch: Record<string, unknown> = { status: data.to, statusAt: now };
      const notes: Note[] = [];
      const vehicle = await tx.vehicle.findUnique({ where: { id: wo.vehicleId }, select: { plate: true } });
      const plate = formatPlate(vehicle?.plate ?? "");

      if (data.to === "INSPECTING") await ensureInspection(tx, wo.id);
      // Part yang dulu kurang harus sudah dipesan sebelum lanjut dikerjakan.
      if (from === "WAITING_PARTS" && data.to === "IN_PROGRESS") await reserveMissingParts(tx, wo.id, now);
      if (data.to === "IN_PROGRESS") {
        const current = await tx.workOrder.findUnique({ where: { id: wo.id }, select: { startedAt: true } });
        if (!current?.startedAt) patch.startedAt = now;
      }
      if (data.to === "READY") {
        patch.readyAt = now;
        // Mekanik yang menandai selesai: pemilik (dan admin, kalau ada) diberi tahu untuk cek mobil dan buat nota.
        if (user.role === "MEKANIK") notes.push(await notifyRoles(tx, ["OWNER", "ADMIN"], { title: "Siap diambil", body: `${plate} selesai dikerjakan`, href: `/admin/wo/${wo.id}` }));
        // Titik komit stok WO (SPEC 6.5): part keluar fisik saat mobil siap diambil.
        await commitReservations(tx, { refType: "WORKORDER", refId: wo.id, movementType: "WORKORDER", actorId: user.id, note: wo.code });
      }
      if (data.to === "DONE") {
        patch.pickedUpAt = now;
        patch.tokenExpiresAt = woTokenExpiry(now);
        await markVehicleServiced(tx, wo.id, now);
      }
      if (data.to === "CANCELLED") {
        await release(tx, "WORKORDER", wo.id);
        patch.tokenExpiresAt = woTokenExpiry(now);
      }

      await tx.workOrder.update({ where: { id: wo.id }, data: patch });
      await addWoEvent(tx, { workOrderId: wo.id, type: "STATUS", actorId: user.id, fromStatus: from, toStatus: data.to, isPublic: true, note: data.note || null });
      return {
        result: { status: data.to },
        audit: { action: "workorder.status", entity: "workorder", entityId: wo.id, diff: { from, to: data.to } },
        push: notes,
      };
    },
  });
  if (res.ok) revalidateWo();
  return res;
}

/** DONE butuh nota lunas atau "Diambil, belum lunas" dengan nota terbit (SPEC 6.3). */
async function assertCanFinish(tx: Tx, woId: string) {
  const wo = await tx.workOrder.findUnique({ where: { id: woId }, select: { pickedUpUnpaid: true } });
  const inv = await tx.invoice.findFirst({ where: { workOrderId: woId, status: { not: "VOID" } }, select: { status: true } });
  if (inv?.status === "PAID") return;
  if (wo?.pickedUpUnpaid && inv && inv.status !== "DRAFT") return;
  throw new UserFacingError(
    inv && inv.status !== "DRAFT" ? "Nota belum lunas. Catat pembayaran, atau pilih Diambil, belum lunas." : "Terbitkan nota dulu sebelum menyelesaikan WO.",
  );
}

/** Servis terakhir kendaraan = saat WO selesai (dipakai pengingat servis, SPEC 6.9). */
async function markVehicleServiced(tx: Tx, workOrderId: string, now: Date) {
  const wo = await tx.workOrder.findUnique({ where: { id: workOrderId }, select: { vehicleId: true } });
  if (wo) await tx.vehicle.update({ where: { id: wo.vehicleId }, data: { lastServiceAt: now } });
}

/** Mobil diambil sebelum lunas: WO selesai, nota tetap jadi piutang. */
export async function pickUpUnpaid(input: unknown): Promise<ActionResult<null>> {
  const res = await runAction({
    input,
    schema: z.object({ workOrderId: z.string().min(1).max(64), note: z.string().trim().min(3, "Tulis catatan, mis. janji bayar tanggal berapa.").max(300) }),
    permission: "payment.write",
    run: async ({ tx, data, user }) => {
      await lockWo(tx, data.workOrderId);
      const wo = await tx.workOrder.findUnique({ where: { id: data.workOrderId }, select: { id: true, status: true } });
      if (!wo || wo.status !== "READY") throw new UserFacingError("Hanya WO Siap diambil yang bisa diambil belum lunas.");
      const inv = await tx.invoice.findFirst({ where: { workOrderId: wo.id, status: { in: ["UNPAID", "PARTIAL"] } }, select: { code: true } });
      if (!inv) throw new UserFacingError("Terbitkan nota dulu. Kalau sudah lunas, cukup pilih Selesai.");
      const now = new Date();
      await tx.workOrder.update({ where: { id: wo.id }, data: { pickedUpUnpaid: true, status: "DONE", statusAt: now, pickedUpAt: now, tokenExpiresAt: woTokenExpiry(now) } });
      await markVehicleServiced(tx, wo.id, now);
      await addWoEvent(tx, { workOrderId: wo.id, type: "STATUS", actorId: user.id, fromStatus: "READY", toStatus: "DONE", isPublic: true, note: `Diambil, nota ${inv.code} belum lunas.` });
      await addWoEvent(tx, { workOrderId: wo.id, type: "NOTE", actorId: user.id, note: data.note });
      return { result: null, audit: { action: "workorder.pickup_unpaid", entity: "workorder", entityId: wo.id, diff: { invoice: inv.code, note: data.note } } };
    },
  });
  if (res.ok) revalidateWo();
  return res;
}

export async function addWoNote(input: unknown): Promise<ActionResult<null>> {
  const res = await runAction({
    input,
    schema: noteSchema,
    permission: "wo.work",
    run: async ({ tx, data, user }) => {
      const wo = await loadWoForUser(tx, data.workOrderId, user);
      // Catatan publik tampil ke pelanggan; hanya admin/owner yang menentukan.
      const isPublic = data.isPublic && can(user.role, "wo.manage");
      await addWoEvent(tx, { workOrderId: wo.id, type: "NOTE", actorId: user.id, note: data.note, isPublic });
      return { result: null, audit: { action: "workorder.note", entity: "workorder", entityId: wo.id, diff: { isPublic } } };
    },
  });
  if (res.ok) revalidateWo();
  return res;
}

export async function setPromisedAt(input: unknown): Promise<ActionResult<null>> {
  const res = await runAction({
    input,
    schema: promisedSchema,
    permission: "wo.manage",
    run: async ({ tx, data, user }) => {
      const wo = await loadWoForUser(tx, data.workOrderId, user);
      const promisedAt = toPromised(data.promisedAt);
      await tx.workOrder.update({ where: { id: wo.id }, data: { promisedAt } });
      return { result: null, audit: { action: "workorder.promised", entity: "workorder", entityId: wo.id, diff: { promisedAt: promisedAt?.toISOString() ?? null } } };
    },
  });
  if (res.ok) revalidateWo();
  return res;
}

/**
 * Ambil part (scan barcode/SKU) untuk WO (SPEC 7.4). Part harus ada di estimasi yang disetujui.
 * Stok fisik baru dikurangi saat WO Siap diambil; di sini hanya dicatat di timeline.
 */
export async function pickPart(input: unknown): Promise<ActionResult<{ name: string }>> {
  return runAction({
    input,
    schema: pickPartSchema,
    permission: "stock.pick",
    run: async ({ tx, data, user }) => {
      const wo = await loadWoForUser(tx, data.workOrderId, user);
      const code = data.code.trim();
      const product = await tx.product.findFirst({ where: { OR: [{ barcode: code }, { sku: { equals: code, mode: "insensitive" } }] }, select: { id: true, name: true } });
      if (!product) throw new UserFacingError("Kode part tidak dikenal. Cek lagi barcode atau SKU-nya.");
      const approved = await tx.estimateItem.findFirst({
        where: { productId: product.id, decision: "APPROVED", estimate: { workOrderId: wo.id } },
        select: { id: true, qty: true },
      });
      if (!approved) throw new UserFacingError("Part ini belum ada di estimasi yang disetujui. Minta admin menambahkannya.");
      await addWoEvent(tx, { workOrderId: wo.id, type: "NOTE", actorId: user.id, note: `Part diambil: ${product.name} (${approved.qty}).` });
      return { result: { name: product.name }, audit: { action: "workorder.pick", entity: "workorder", entityId: wo.id, diff: { productId: product.id } } };
    },
  });
}

function revalidateWo() {
  revalidatePath("/admin/bengkel");
  revalidatePath("/admin/wo/[id]", "page");
  revalidatePath("/admin/mekanik", "layout");
  revalidatePath("/admin");
}

/** Hasil scan kartu WO ("GBK:W-2612-0001" atau kode saja) → id WO. Hanya baca, tanpa audit. */
export async function resolveWoCode(input: unknown): Promise<ActionResult<{ id: string }>> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Sesi berakhir. Masuk lagi." };
  const raw = typeof input === "string" ? input.trim() : "";
  const code = raw.replace(/^GBK:/i, "").slice(0, 32);
  if (!/^[A-Z0-9-]{3,32}$/i.test(code)) return { ok: false, error: "Ini bukan kartu WO GBK." };
  const id = await findWoIdByCode(user, code);
  if (!id) return { ok: false, error: `WO ${code.toUpperCase()} tidak ditemukan atau tidak ditugaskan ke kamu.` };
  return { ok: true, data: { id } };
}
