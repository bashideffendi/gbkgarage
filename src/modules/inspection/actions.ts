"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { runAction, type ActionResult } from "@/lib/action";
import { audit } from "@/lib/audit";
import { db, type Tx } from "@/lib/db";
import { UserFacingError } from "@/lib/errors";
import { hitRateLimit } from "@/lib/rate-limit";
import { can, type AuthUser } from "@/lib/rbac";
import { getClientIp } from "@/lib/session";
import { isTokenExpired, isTokenShape } from "@/lib/token";
import { confirmPhoto } from "@/modules/media/store";
import { deliverPush } from "@/modules/notify/service";
import { addWoEvent, loadWoForUser } from "@/modules/workorder/store";
import {
  completeInspectionSchema,
  inspectionItemSchema,
  itemIdSchema,
  photoSchema,
  portalResponseSchema,
  proposeItemSchema,
  sendEstimateSchema,
  updateItemSchema,
  verbalResponseSchema,
} from "./schema";
import { MAX_PHOTOS_PER_ITEM, sendBlocker } from "./service";
import { applyEstimateResponse, getOrCreateDraftEstimate, loadEditableItem } from "./store";

// Inspeksi & estimasi (SPEC 6.4). MEKANIK hanya untuk WO yang ditugaskan (dicek di loadWoForUser).

async function loadItemForUser(tx: Tx, itemId: string, user: AuthUser) {
  const item = await tx.inspectionItem.findUnique({
    where: { id: itemId },
    select: { id: true, mediaIds: true, label: true, inspection: { select: { workOrderId: true } } },
  });
  if (!item) throw new UserFacingError("Item inspeksi tidak ditemukan.");
  const wo = await loadWoForUser(tx, item.inspection.workOrderId, user);
  if (wo.status === "DONE" || wo.status === "CANCELLED") throw new UserFacingError("WO ini sudah ditutup.");
  return { item, wo };
}

export async function updateInspectionItem(input: unknown): Promise<ActionResult<null>> {
  return runAction({
    input,
    schema: inspectionItemSchema,
    permission: "wo.work",
    run: async ({ tx, data, user }) => {
      const { item, wo } = await loadItemForUser(tx, data.itemId, user);
      await tx.inspectionItem.update({
        where: { id: item.id },
        data: { status: data.status, note: data.note === undefined ? undefined : data.note || null, measurement: data.measurement === undefined ? undefined : data.measurement || null },
      });
      // Perubahan isi inspeksi sering; audit cukup untuk status.
      return { result: null, audit: data.status ? { action: "inspection.item", entity: "workorder", entityId: wo.id, diff: { item: item.label, status: data.status } } : null };
    },
  });
}

export async function attachInspectionPhoto(input: unknown): Promise<ActionResult<{ mediaIds: string[] }>> {
  const res = await runAction({
    input,
    schema: photoSchema,
    permission: "wo.work",
    run: async ({ tx, data, user }) => {
      const { item, wo } = await loadItemForUser(tx, data.itemId, user);
      if (item.mediaIds.length >= MAX_PHOTOS_PER_ITEM) throw new UserFacingError(`Maksimal ${MAX_PHOTOS_PER_ITEM} foto per item.`);
      await confirmPhoto(tx, { mediaId: data.mediaId, ownerType: "workorder", ownerId: wo.id });
      const mediaIds = [...item.mediaIds, data.mediaId];
      await tx.inspectionItem.update({ where: { id: item.id }, data: { mediaIds } });
      await addWoEvent(tx, { workOrderId: wo.id, type: "PHOTO", actorId: user.id, note: `Foto: ${item.label}` });
      return { result: { mediaIds }, audit: { action: "inspection.photo", entity: "workorder", entityId: wo.id, diff: { item: item.label } } };
    },
  });
  if (res.ok) revalidateWoPages();
  return res;
}

export async function removeInspectionPhoto(input: unknown): Promise<ActionResult<{ mediaIds: string[] }>> {
  return runAction({
    input,
    schema: photoSchema,
    permission: "wo.work",
    run: async ({ tx, data, user }) => {
      const { item, wo } = await loadItemForUser(tx, data.itemId, user);
      const mediaIds = item.mediaIds.filter((id) => id !== data.mediaId);
      await tx.inspectionItem.update({ where: { id: item.id }, data: { mediaIds } });
      // Objek di bucket dibersihkan cron (confirmedAt dikosongkan → dianggap yatim setelah 24 jam).
      await tx.media.updateMany({ where: { ownerType: "workorder", ownerId: wo.id, OR: [{ id: data.mediaId }, { key: { contains: data.mediaId } }] }, data: { confirmedAt: null } });
      return { result: { mediaIds }, audit: { action: "inspection.photo.remove", entity: "workorder", entityId: wo.id, diff: { item: item.label } } };
    },
  });
}

export async function completeInspection(input: unknown): Promise<ActionResult<null>> {
  const res = await runAction({
    input,
    schema: completeInspectionSchema,
    permission: "wo.work",
    run: async ({ tx, data, user }) => {
      const wo = await loadWoForUser(tx, data.workOrderId, user);
      const inspection = await tx.inspection.findUnique({ where: { workOrderId: wo.id }, select: { id: true, completedAt: true } });
      if (!inspection) throw new UserFacingError("Inspeksi belum dimulai.");
      await tx.inspection.update({ where: { id: inspection.id }, data: { completedAt: new Date(), completedById: user.id } });
      await addWoEvent(tx, { workOrderId: wo.id, type: "NOTE", actorId: user.id, isPublic: true, note: "Pemeriksaan selesai. Hasilnya bisa dilihat di halaman ini." });
      return { result: null, audit: { action: "inspection.complete", entity: "workorder", entityId: wo.id } };
    },
  });
  if (res.ok) revalidateWoPages();
  return res;
}

// ── Estimasi ──

export async function proposeEstimateItem(input: unknown): Promise<ActionResult<{ id: string }>> {
  const res = await runAction({
    input,
    schema: proposeItemSchema,
    permission: "estimate.propose",
    run: async ({ tx, data, user }) => {
      const wo = await loadWoForUser(tx, data.workOrderId, user);
      if (wo.status === "DONE" || wo.status === "CANCELLED" || wo.status === "READY") throw new UserFacingError("WO ini tidak bisa ditambah pekerjaan lagi.");
      const canPrice = can(user.role, "estimate.price");
      let unitPrice: number | null = canPrice ? (data.unitPrice ?? null) : null;
      // Harga default dari katalog kalau admin memilih jasa/part tanpa mengisi harga.
      if (canPrice && unitPrice === null) {
        if (data.serviceItemId) unitPrice = (await tx.serviceItem.findUnique({ where: { id: data.serviceItemId }, select: { price: true } }))?.price ?? null;
        if (data.productId) unitPrice = (await tx.product.findUnique({ where: { id: data.productId }, select: { price: true } }))?.price ?? null;
      }
      if (data.kind === "PART" && data.productId) {
        const product = await tx.product.findUnique({ where: { id: data.productId }, select: { active: true } });
        if (!product?.active) throw new UserFacingError("Part ini tidak aktif.");
      }
      const estimate = await getOrCreateDraftEstimate(tx, wo.id);
      const item = await tx.estimateItem.create({
        data: {
          estimateId: estimate.id,
          kind: data.kind,
          description: data.description,
          qty: data.qty,
          unitPrice,
          priority: data.priority,
          inspectionItemId: data.inspectionItemId,
          serviceItemId: data.serviceItemId,
          productId: data.productId,
          proposedById: user.id,
        },
        select: { id: true },
      });
      return { result: item, audit: { action: "estimate.item.add", entity: "workorder", entityId: wo.id, diff: { description: data.description, round: estimate.round } } };
    },
  });
  if (res.ok) revalidateWoPages();
  return res;
}

export async function updateEstimateItem(input: unknown): Promise<ActionResult<null>> {
  const res = await runAction({
    input,
    schema: updateItemSchema,
    permission: "estimate.price",
    run: async ({ tx, data }) => {
      const item = await loadEditableItem(tx, data.itemId);
      await tx.estimateItem.update({ where: { id: item.id }, data: { description: data.description, qty: data.qty, unitPrice: data.unitPrice, priority: data.priority } });
      return { result: null, audit: { action: "estimate.item.update", entity: "workorder", entityId: item.estimate.workOrderId, diff: data } };
    },
  });
  if (res.ok) revalidateWoPages();
  return res;
}

export async function removeEstimateItem(input: unknown): Promise<ActionResult<null>> {
  const res = await runAction({
    input,
    schema: itemIdSchema,
    permission: "estimate.propose",
    run: async ({ tx, data, user }) => {
      const item = await loadEditableItem(tx, data.itemId);
      await loadWoForUser(tx, item.estimate.workOrderId, user);
      if (!can(user.role, "estimate.price") && item.proposedById !== user.id) throw new UserFacingError("Kamu hanya bisa menghapus usulanmu sendiri.");
      await tx.estimateItem.delete({ where: { id: item.id } });
      return { result: null, audit: { action: "estimate.item.remove", entity: "workorder", entityId: item.estimate.workOrderId } };
    },
  });
  if (res.ok) revalidateWoPages();
  return res;
}

export async function sendEstimate(input: unknown): Promise<ActionResult<{ round: number }>> {
  const res = await runAction({
    input,
    schema: sendEstimateSchema,
    permission: "estimate.price",
    run: async ({ tx, data, user }) => {
      const wo = await loadWoForUser(tx, data.workOrderId, user);
      const draft = await tx.estimate.findFirst({
        where: { workOrderId: wo.id, status: "DRAFT" },
        orderBy: { round: "desc" },
        select: { id: true, round: true, items: { select: { qty: true, unitPrice: true } } },
      });
      if (!draft) throw new UserFacingError("Belum ada estimasi untuk dikirim.");
      const blocker = sendBlocker(draft.items);
      if (blocker) throw new UserFacingError(blocker);
      const now = new Date();
      await tx.estimate.update({ where: { id: draft.id }, data: { status: "SENT", sentAt: now } });
      if (wo.status === "INSPECTING") {
        await tx.workOrder.update({ where: { id: wo.id }, data: { status: "AWAITING_APPROVAL", statusAt: now } });
        await addWoEvent(tx, { workOrderId: wo.id, type: "STATUS", actorId: user.id, fromStatus: "INSPECTING", toStatus: "AWAITING_APPROVAL", isPublic: true });
      }
      await addWoEvent(tx, { workOrderId: wo.id, type: "NOTE", actorId: user.id, isPublic: true, note: `Estimasi ronde ${draft.round} dikirim. Silakan pilih pekerjaan yang disetujui.` });
      return { result: { round: draft.round }, audit: { action: "estimate.send", entity: "workorder", entityId: wo.id, diff: { round: draft.round } } };
    },
  });
  if (res.ok) revalidateWoPages();
  return res;
}

export async function recordVerbalResponse(input: unknown): Promise<ActionResult<{ approvedCount: number; shortages: string[] }>> {
  const res = await runAction({
    input,
    schema: verbalResponseSchema,
    permission: "estimate.price",
    run: async ({ tx, data, user }) => {
      const out = await applyEstimateResponse(tx, {
        estimateId: data.estimateId,
        approvedIds: data.approvedIds,
        via: data.via,
        note: data.note,
        responderName: user.name,
        actorId: user.id,
        now: new Date(),
      });
      return {
        result: { approvedCount: out.approvedCount, shortages: out.shortages },
        audit: { action: "estimate.respond", entity: "estimate", entityId: data.estimateId, diff: { via: data.via, approved: data.approvedIds } },
        push: out.notes,
      };
    },
  });
  if (res.ok) revalidateWoPages();
  return res;
}

/** Persetujuan pelanggan dari /s/ (publik, bertoken): honeypot + rate limit + validasi (CLAUDE.md aturan 8). */
export async function respondEstimateByToken(input: unknown): Promise<ActionResult<{ approvedCount: number }>> {
  const parsed = portalResponseSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: "Periksa lagi isian yang ditandai.", fieldErrors: z.flattenError(parsed.error).fieldErrors as Record<string, string[] | undefined> };
  }
  const data = parsed.data;
  if (data.website !== "") return { ok: false, error: "Persetujuan belum bisa dikirim. Muat ulang halaman." };
  if (!isTokenShape(data.token)) return { ok: false, error: "Link tidak berlaku." };
  try {
    const ip = await getClientIp();
    if (!(await hitRateLimit("estimate", ip, 20, 3600))) return { ok: false, error: "Terlalu banyak percobaan. Coba lagi nanti." };
    const out = await db.$transaction(async (tx) => {
      const wo = await tx.workOrder.findUnique({ where: { token: data.token }, select: { id: true, tokenExpiresAt: true } });
      if (!wo || isTokenExpired(wo.tokenExpiresAt)) throw new UserFacingError("Link tidak berlaku.");
      const estimate = await tx.estimate.findUnique({ where: { id: data.estimateId }, select: { workOrderId: true } });
      if (!estimate || estimate.workOrderId !== wo.id) throw new UserFacingError("Estimasi tidak ditemukan.");
      const result = await applyEstimateResponse(tx, {
        estimateId: data.estimateId,
        approvedIds: data.approvedIds,
        via: "PORTAL",
        responderName: data.name,
        responderIp: ip,
        actorId: null,
        now: new Date(),
      });
      await audit(tx, { actorId: null, action: "estimate.respond", entity: "estimate", entityId: data.estimateId, diff: { via: "PORTAL", approved: data.approvedIds, name: data.name }, ip });
      return result;
    });
    await deliverPush(out.notes);
    revalidateWoPages();
    return { ok: true, data: { approvedCount: out.approvedCount } };
  } catch (error) {
    if (error instanceof UserFacingError) return { ok: false, error: error.message };
    console.error("[estimate.portal]", error);
    return { ok: false, error: "Terjadi kesalahan di server. Coba lagi." };
  }
}

function revalidateWoPages() {
  revalidatePath("/admin/bengkel");
  revalidatePath("/admin/wo/[id]", "page");
  revalidatePath("/admin/mekanik", "layout");
}
