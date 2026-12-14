import type { Tx } from "@/lib/db";
import { UserFacingError } from "@/lib/errors";
import { formatPlate } from "@/lib/plate";
import { reserve } from "@/lib/stock";
import { deliverPush, notifyRoles, notifyUsers, type Note } from "@/modules/notify/service";
import { SETTING_KEYS } from "@/modules/settings/schema";
import { addWoEvent } from "@/modules/workorder/store";
import { DEFAULT_INSPECTION_TEMPLATE, decide, inspectionTemplateSchema, itemsFromTemplate, type InspectionTemplate } from "./service";

export { deliverPush };

export async function getInspectionTemplate(tx: Tx): Promise<InspectionTemplate> {
  const row = await tx.setting.findUnique({ where: { key: SETTING_KEYS.inspectionTemplate }, select: { value: true } });
  const parsed = row ? inspectionTemplateSchema.safeParse(row.value) : null;
  return parsed?.success ? parsed.data : DEFAULT_INSPECTION_TEMPLATE;
}

/** Buat inspeksi dari template kalau belum ada (saat WO masuk Diperiksa). */
export async function ensureInspection(tx: Tx, workOrderId: string) {
  const existing = await tx.inspection.findUnique({ where: { workOrderId }, select: { id: true } });
  if (existing) return existing.id;
  const template = await getInspectionTemplate(tx);
  const inspection = await tx.inspection.create({
    data: { workOrderId, templateVersion: template.version, items: { create: itemsFromTemplate(template) } },
    select: { id: true },
  });
  return inspection.id;
}

/** Estimasi DRAFT ronde terakhir; kalau ronde terakhir sudah dikirim/direspons, buat ronde baru (SPEC 6.4). */
export async function getOrCreateDraftEstimate(tx: Tx, workOrderId: string) {
  const last = await tx.estimate.findFirst({ where: { workOrderId }, orderBy: { round: "desc" }, select: { id: true, round: true, status: true } });
  if (last?.status === "DRAFT") return last;
  return tx.estimate.create({ data: { workOrderId, round: (last?.round ?? 0) + 1 }, select: { id: true, round: true, status: true } });
}

/** Item estimasi yang boleh diubah: hanya di ronde DRAFT. */
export async function loadEditableItem(tx: Tx, itemId: string) {
  const item = await tx.estimateItem.findUnique({
    where: { id: itemId },
    select: { id: true, proposedById: true, estimate: { select: { id: true, status: true, workOrderId: true } } },
  });
  if (!item) throw new UserFacingError("Item estimasi tidak ditemukan.");
  if (item.estimate.status !== "DRAFT") throw new UserFacingError("Estimasi ini sudah dikirim. Temuan baru masuk ke estimasi berikutnya.");
  return item;
}

/**
 * Catat keputusan pelanggan (portal atau lisan). Item dicentang APPROVED, sisanya DECLINED.
 * Part yang disetujui langsung direservasi; kalau stok kurang, WO dipindah ke Menunggu part.
 */
export async function applyEstimateResponse(
  tx: Tx,
  input: {
    estimateId: string;
    approvedIds: string[];
    via: "PORTAL" | "PHONE" | "IN_PERSON";
    responderName?: string | null;
    responderIp?: string | null;
    note?: string | null;
    actorId: string | null;
    now: Date;
  },
): Promise<{ approvedCount: number; total: number; shortages: string[]; notes: Note[] }> {
  const estimate = await tx.estimate.findUnique({
    where: { id: input.estimateId },
    select: {
      id: true,
      status: true,
      round: true,
      workOrderId: true,
      items: { select: { id: true, kind: true, productId: true, qty: true, description: true } },
      workOrder: { select: { id: true, status: true, code: true, vehicle: { select: { plate: true } }, mechanics: { select: { userId: true } } } },
    },
  });
  if (!estimate) throw new UserFacingError("Estimasi tidak ditemukan.");
  await tx.$queryRaw`SELECT id FROM estimate WHERE id = ${estimate.id} FOR UPDATE`;
  const fresh = await tx.estimate.findUnique({ where: { id: estimate.id }, select: { status: true } });
  if (fresh?.status !== "SENT") throw new UserFacingError("Estimasi ini sudah direspons atau belum dikirim.");

  const result = decide(
    estimate.items.map((i) => i.id),
    input.approvedIds,
  );
  if (!result.ok) throw new UserFacingError(result.reason);
  for (const [id, decision] of result.decisions) await tx.estimateItem.update({ where: { id }, data: { decision } });
  await tx.estimate.update({
    where: { id: estimate.id },
    data: {
      status: "RESPONDED",
      respondedAt: input.now,
      respondedVia: input.via,
      responderName: input.responderName ?? null,
      responderIp: input.responderIp ?? null,
      responseNote: input.note || null,
    },
  });

  // Reservasi part yang disetujui, per item, supaya satu part yang kurang tidak membatalkan yang lain.
  const shortages: string[] = [];
  for (const item of estimate.items) {
    if (item.kind !== "PART" || !item.productId || result.decisions.get(item.id) !== "APPROVED") continue;
    try {
      await reserve(tx, { items: [{ productId: item.productId, qty: item.qty }], refType: "WORKORDER", refId: estimate.workOrderId }, input.now);
    } catch (error) {
      if (error instanceof UserFacingError) shortages.push(item.description);
      else throw error;
    }
  }

  const approvedCount = [...result.decisions.values()].filter((d) => d === "APPROVED").length;
  const total = estimate.items.length;
  const wo = estimate.workOrder;
  const viaText = input.via === "PORTAL" ? "lewat link" : input.via === "PHONE" ? "lewat telepon" : "langsung di bengkel";
  await addWoEvent(tx, {
    workOrderId: wo.id,
    type: "NOTE",
    actorId: input.actorId,
    isPublic: true,
    note: `Estimasi ronde ${estimate.round}: ${approvedCount} dari ${total} pekerjaan disetujui ${viaText}.`,
  });
  if (shortages.length > 0) {
    await addWoEvent(tx, { workOrderId: wo.id, type: "NOTE", actorId: null, note: `Stok kurang: ${shortages.join(", ")}.` });
  }

  // Status otomatis (SPEC 6.3): Menunggu persetujuan → Dikerjakan / Menunggu part.
  if (wo.status === "AWAITING_APPROVAL") {
    const to = shortages.length > 0 ? "WAITING_PARTS" : "IN_PROGRESS";
    await tx.workOrder.update({ where: { id: wo.id }, data: { status: to, statusAt: input.now, startedAt: input.now } });
    await addWoEvent(tx, { workOrderId: wo.id, type: "STATUS", actorId: input.actorId, fromStatus: "AWAITING_APPROVAL", toStatus: to, isPublic: true });
  }

  const plate = formatPlate(wo.vehicle.plate);
  const payload = { title: "Estimasi direspons", body: `${plate}: ${approvedCount} dari ${total} pekerjaan disetujui`, href: `/admin/wo/${wo.id}` };
  const notes = [await notifyRoles(tx, ["OWNER", "ADMIN"], payload, wo.mechanics.map((m) => m.userId))];
  return { approvedCount, total, shortages, notes };
}

export { notifyUsers };

/**
 * Part disetujui yang belum ter-reservasi (mis. stok sempat kurang) dipesan sekarang.
 * Dipanggil saat Menunggu part → Dikerjakan. Gagal (UserFacingError) kalau stok masih kurang.
 */
export async function reserveMissingParts(tx: Tx, workOrderId: string, now: Date) {
  const approved = await tx.estimateItem.groupBy({
    by: ["productId"],
    where: { kind: "PART", decision: "APPROVED", productId: { not: null }, estimate: { workOrderId } },
    _sum: { qty: true },
  });
  if (approved.length === 0) return;
  const held = await tx.stockReservation.groupBy({
    by: ["productId"],
    where: { refType: "WORKORDER", refId: workOrderId, status: { in: ["ACTIVE", "COMMITTED"] } },
    _sum: { qty: true },
  });
  const heldMap = new Map(held.map((h) => [h.productId, h._sum.qty ?? 0]));
  const missing = approved
    .map((a) => ({ productId: a.productId as string, qty: (a._sum.qty ?? 0) - (heldMap.get(a.productId as string) ?? 0) }))
    .filter((m) => m.qty > 0);
  if (missing.length > 0) await reserve(tx, { items: missing, refType: "WORKORDER", refId: workOrderId }, now);
}
