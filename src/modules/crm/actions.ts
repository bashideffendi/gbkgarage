"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { runAction, UserFacingError, type ActionResult } from "@/lib/action";
import { audit } from "@/lib/audit";
import { db } from "@/lib/db";
import { normalizePhone } from "@/lib/phone";
import { hitRateLimit } from "@/lib/rate-limit";
import { getClientIp } from "@/lib/session";
import { generateToken, isTokenExpired, isTokenShape } from "@/lib/token";
import { deliverPush, notifyRoles } from "@/modules/notify/service";
import { isHumanFillTime } from "@/modules/order/service";
import { campaignSchema, customerIdSchema, customerSchema, moderateSchema, recipientSchema, reminderUpdateSchema, reviewSubmitSchema } from "./schema";
import { segmentCustomerIds } from "./queries";
import { normalizeTags, shortName, type SegmentKey } from "./service";

// Mutasi CRM: Zod → izin → transaksi → audit (CLAUDE.md aturan 5).

export async function updateCustomer(input: unknown): Promise<ActionResult<null>> {
  const res = await runAction({
    input,
    schema: customerSchema,
    permission: "customer.write",
    run: async ({ tx, data }) => {
      const phone = normalizePhone(data.phone)!;
      const dup = await tx.customer.findFirst({ where: { phone, NOT: { id: data.id } }, select: { name: true } });
      if (dup) throw new UserFacingError(`Nomor itu sudah dipakai pelanggan ${dup.name}.`);
      const values = {
        name: data.name,
        phone,
        email: data.email || null,
        address: data.address || null,
        notes: data.notes || null,
        tags: normalizeTags(data.tags),
        waOptOut: data.waOptOut,
      };
      await tx.customer.update({ where: { id: data.id }, data: values });
      // Berhenti dikirimi pesan → antrean pengingatnya dilewati.
      if (data.waOptOut) await tx.serviceReminder.updateMany({ where: { customerId: data.id, status: "QUEUED" }, data: { status: "SKIPPED", note: "Pelanggan minta tidak dikirimi" } });
      return { result: null, audit: { action: "customer.update", entity: "customer", entityId: data.id, diff: values } };
    },
  });
  if (res.ok) revalidateCrm();
  return res;
}

/** Ganti link kartu pelanggan /k/ (kalau link bocor). Link lama langsung tidak berlaku. */
export async function rotateCardToken(input: unknown): Promise<ActionResult<null>> {
  return runAction({
    input,
    schema: customerIdSchema,
    permission: "customer.write",
    run: async ({ tx, data }) => {
      await tx.customer.update({ where: { id: data.customerId }, data: { cardToken: generateToken() } });
      return { result: null, audit: { action: "customer.rotate_card", entity: "customer", entityId: data.customerId } };
    },
  });
}

/** Anonimkan (SPEC 10.4): nama, kontak, plat diganti; transaksi tetap untuk laporan. */
export async function anonymizeCustomer(input: unknown): Promise<ActionResult<null>> {
  const res = await runAction({
    input,
    schema: customerIdSchema,
    permission: "customer.anonymize",
    run: async ({ tx, data }) => {
      const c = await tx.customer.findUnique({ where: { id: data.customerId }, select: { id: true, vehicles: { select: { id: true } } } });
      if (!c) throw new UserFacingError("Pelanggan tidak ditemukan.");
      const rand = () => Math.floor(Math.random() * 1e9).toString().padStart(9, "0");
      await tx.customer.update({
        where: { id: c.id },
        data: { name: "Pelanggan dihapus", phone: `6200${rand()}`, email: null, address: null, notes: null, tags: [], waOptOut: true, cardToken: generateToken() },
      });
      for (const v of c.vehicles) {
        await tx.vehicle.update({ where: { id: v.id }, data: { plate: `ANON${v.id.slice(-10).toUpperCase()}`, vin: null, notes: null } });
      }
      await tx.serviceReminder.updateMany({ where: { customerId: c.id, status: "QUEUED" }, data: { status: "SKIPPED", note: "Data dianonimkan" } });
      await tx.campaignRecipient.updateMany({ where: { customerId: c.id, status: "QUEUED" }, data: { status: "SKIPPED" } });
      await tx.review.updateMany({ where: { customerId: c.id }, data: { publishedName: "Pelanggan", comment: null } });
      return { result: null, audit: { action: "customer.anonymize", entity: "customer", entityId: c.id } };
    },
  });
  if (res.ok) {
    revalidateCrm();
    revalidatePath("/ulasan");
  }
  return res;
}

export async function updateReminder(input: unknown): Promise<ActionResult<null>> {
  const res = await runAction({
    input,
    schema: reminderUpdateSchema,
    permission: "wa.send",
    run: async ({ tx, data, user }) => {
      const r = await tx.serviceReminder.findUnique({ where: { id: data.id }, select: { status: true } });
      if (!r) throw new UserFacingError("Pengingat tidak ditemukan.");
      await tx.serviceReminder.update({
        where: { id: data.id },
        data: { status: data.status, note: data.note || undefined, ...(data.status === "QUEUED" ? { sentAt: null, sentById: null } : { sentById: user.id }) },
      });
      return { result: null, audit: { action: "reminder.update", entity: "service_reminder", entityId: data.id, diff: { from: r.status, to: data.status } } };
    },
  });
  if (res.ok) revalidateCrm();
  return res;
}

/** Kampanye: penerima dibekukan dari segmen saat dibuat; pelanggan waOptOut tidak ikut. */
export async function createCampaign(input: unknown): Promise<ActionResult<{ id: string; recipients: number }>> {
  const parsed = campaignSchema.safeParse(input);
  const ids = parsed.success ? await segmentCustomerIds(parsed.data.segment as SegmentKey, new Date(), 500) : [];
  const res = await runAction({
    input,
    schema: campaignSchema,
    permission: "wa.send",
    run: async ({ tx, data, user }) => {
      const eligible = await tx.customer.findMany({ where: { id: { in: ids }, waOptOut: false }, select: { id: true } });
      if (eligible.length === 0) throw new UserFacingError("Segmen ini belum punya penerima. Pilih segmen lain.");
      const c = await tx.campaign.create({ data: { name: data.name, templateKey: data.templateKey, filter: { segment: data.segment }, createdById: user.id }, select: { id: true } });
      await tx.campaignRecipient.createMany({ data: eligible.map((e) => ({ campaignId: c.id, customerId: e.id })) });
      return {
        result: { id: c.id, recipients: eligible.length },
        audit: { action: "campaign.create", entity: "campaign", entityId: c.id, diff: { name: data.name, segment: data.segment, templateKey: data.templateKey, recipients: eligible.length } },
      };
    },
  });
  if (res.ok) revalidatePath("/admin/kampanye", "layout");
  return res;
}

export async function setRecipientStatus(input: unknown): Promise<ActionResult<null>> {
  const res = await runAction({
    input,
    schema: recipientSchema,
    permission: "wa.send",
    run: async ({ tx, data }) => {
      const r = await tx.campaignRecipient.updateMany({ where: { campaignId: data.campaignId, customerId: data.customerId }, data: { status: data.status, sentAt: null } });
      if (r.count === 0) throw new UserFacingError("Penerima tidak ditemukan.");
      return { result: null, audit: { action: "campaign.recipient", entity: "campaign", entityId: data.campaignId, diff: { customerId: data.customerId, status: data.status } } };
    },
  });
  if (res.ok) revalidatePath("/admin/kampanye", "layout");
  return res;
}

export async function moderateReview(input: unknown): Promise<ActionResult<null>> {
  const res = await runAction({
    input,
    schema: moderateSchema,
    permission: "review.moderate",
    run: async ({ tx, data, user }) => {
      const r = await tx.review.findUnique({ where: { id: data.id }, select: { status: true, allowPublish: true, rating: true, customer: { select: { name: true } } } });
      if (!r || r.status === "AWAITING") throw new UserFacingError("Ulasan belum diisi pelanggan.");
      if (data.action === "publish" && !r.allowPublish) throw new UserFacingError("Pelanggan tidak mengizinkan ulasan ini tampil di website.");
      await tx.review.update({
        where: { id: data.id },
        data: {
          status: data.action === "publish" ? "PUBLISHED" : "HIDDEN",
          publishedName: data.action === "publish" ? shortName(r.customer.name) : undefined,
          moderatedById: user.id,
          moderatedAt: new Date(),
        },
      });
      return { result: null, audit: { action: `review.${data.action}`, entity: "review", entityId: data.id, diff: { from: r.status, rating: r.rating } } };
    },
  });
  if (res.ok) {
    revalidatePath("/admin/ulasan");
    revalidatePath("/ulasan");
    revalidatePath("/");
  }
  return res;
}

/** Ulasan dari portal /r/ (publik): honeypot + waktu isi + rate limit per IP + token. */
export async function submitReview(input: unknown): Promise<ActionResult<null>> {
  const parsed = reviewSubmitSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: "Periksa lagi isian yang ditandai.", fieldErrors: z.flattenError(parsed.error).fieldErrors as Record<string, string[] | undefined> };
  }
  const data = parsed.data;
  if (data.website !== "" || !isHumanFillTime(data.startedAt)) return { ok: false, error: "Ulasan belum bisa dikirim. Muat ulang halaman lalu coba lagi." };
  if (!isTokenShape(data.token)) return { ok: false, error: "Link tidak berlaku." };
  try {
    const ip = await getClientIp();
    if (!(await hitRateLimit("review", ip, 10, 3600))) return { ok: false, error: "Terlalu banyak percobaan. Coba lagi nanti." };
    const note = await db.$transaction(async (tx) => {
      const r = await tx.review.findUnique({ where: { token: data.token }, select: { id: true, status: true, tokenExpiresAt: true } });
      if (!r || isTokenExpired(r.tokenExpiresAt)) throw new UserFacingError("Link tidak berlaku.");
      if (r.status !== "AWAITING") throw new UserFacingError("Ulasan ini sudah dikirim. Terima kasih.");
      await tx.review.update({
        where: { id: r.id },
        data: { rating: data.rating, comment: data.comment || null, allowPublish: data.allowPublish, status: "PENDING", submittedAt: new Date() },
      });
      await audit(tx, { actorId: null, action: "review.submit", entity: "review", entityId: r.id, diff: { rating: data.rating, allowPublish: data.allowPublish }, ip });
      return notifyRoles(tx, ["OWNER"], { title: "Ulasan baru", body: `Ulasan baru, rating ${data.rating}`, href: "/admin/ulasan" });
    });
    await deliverPush(note);
    revalidatePath("/admin/ulasan");
    return { ok: true, data: null };
  } catch (error) {
    if (error instanceof UserFacingError) return { ok: false, error: error.message };
    console.error("[review.submit]", error);
    return { ok: false, error: "Terjadi kesalahan di server. Coba lagi." };
  }
}

function revalidateCrm() {
  revalidatePath("/admin/pelanggan", "layout");
  revalidatePath("/admin/pengingat");
  revalidatePath("/admin");
}
