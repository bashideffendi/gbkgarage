"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { runAction, type ActionResult } from "@/lib/action";
import { audit } from "@/lib/audit";
import { db, type Tx } from "@/lib/db";
import { UserFacingError } from "@/lib/errors";
import { formatRupiah } from "@/lib/money";
import { formatPlate } from "@/lib/plate";
import { hitRateLimit } from "@/lib/rate-limit";
import { can } from "@/lib/rbac";
import { getClientIp, getCurrentUser } from "@/lib/session";
import { isTokenExpired, isTokenShape } from "@/lib/token";
import { confirmPhoto } from "@/modules/media/store";
import { deliverPush, notifyRoles } from "@/modules/notify/service";
import { effectiveOrderStatus, paymentDeadline } from "@/modules/order/service";
import { renewReservations } from "@/modules/order/store";
import { addWoEvent } from "@/modules/workorder/store";
import {
  addItemSchema,
  counterSaleSchema,
  customerSearchSchema,
  fromWoSchema,
  headerSchema,
  invoiceIdSchema,
  itemIdSchema,
  proofSchema,
  recordPaymentSchema,
  updateItemSchema,
  verifyPaymentSchema,
  voidSchema,
} from "./schema";
import { PAYMENT_METHOD_LABEL, checkPaymentAmount, remaining } from "./service";
import { acceptPayment, createDraft, issueDraft, lockDraft, lockInvoice, recalcDraft, resolveAccount, voidInvoiceTx } from "./store";

// Nota & pembayaran (SPEC 6.6, 7.6). Semua mutasi: Zod → izin → transaksi → audit.

/** Buat (atau buka) draf nota dari WO: item disetujui di estimasi jadi baris nota. */
export async function createInvoiceFromWo(input: unknown): Promise<ActionResult<{ id: string; code: string }>> {
  const res = await runAction({
    input,
    schema: fromWoSchema,
    permission: "invoice.write",
    run: async ({ tx, data, user }) => {
      await tx.$queryRaw`SELECT id FROM work_order WHERE id = ${data.workOrderId} FOR UPDATE`;
      const wo = await tx.workOrder.findUnique({
        where: { id: data.workOrderId },
        select: { id: true, code: true, status: true, customerId: true, mechanics: { select: { userId: true } } },
      });
      if (!wo) throw new UserFacingError("WO tidak ditemukan.");
      if (wo.status === "CANCELLED") throw new UserFacingError("WO dibatalkan, tidak bisa dibuat nota.");
      const existing = await tx.invoice.findFirst({ where: { workOrderId: wo.id, status: { not: "VOID" } }, select: { id: true, code: true } });
      if (existing) return { result: existing, audit: null };

      const draft = await createDraft(tx, { source: "WORKORDER", workOrderId: wo.id, customerId: wo.customerId, actorId: user.id, now: new Date() });
      const approved = await tx.estimateItem.findMany({
        where: { decision: "APPROVED", unitPrice: { not: null }, estimate: { workOrderId: wo.id } },
        orderBy: [{ estimate: { round: "asc" } }, { createdAt: "asc" }],
        select: { kind: true, description: true, qty: true, unitPrice: true, productId: true, serviceItemId: true },
      });
      const mechanicIds = wo.mechanics.map((m) => m.userId);
      if (approved.length > 0) {
        await tx.invoiceItem.createMany({
          data: approved.map((a, i) => ({
            invoiceId: draft.id,
            kind: a.kind,
            description: a.description,
            qty: a.qty,
            unitPrice: a.unitPrice ?? 0,
            productId: a.productId,
            serviceItemId: a.serviceItemId,
            mechanicIds: a.kind === "LABOR" ? mechanicIds : [],
            sortOrder: i,
          })),
        });
      }
      await recalcDraft(tx, draft.id, user.role);
      return { result: draft, audit: { action: "invoice.create", entity: "invoice", entityId: draft.id, diff: { workOrderId: wo.id, items: approved.length } } };
    },
  });
  if (res.ok) revalidateInvoice();
  return res;
}

export async function addInvoiceItem(input: unknown): Promise<ActionResult<{ id: string }>> {
  const res = await runAction({
    input,
    schema: addItemSchema,
    permission: "invoice.write",
    run: async ({ tx, data, user }) => {
      const inv = await lockDraft(tx, data.invoiceId);
      let unitPrice = data.unitPrice ?? 0;
      let description = data.description;
      if (data.kind === "PART" && data.productId) {
        const p = await tx.product.findUnique({ where: { id: data.productId }, select: { price: true, name: true, active: true } });
        if (!p?.active) throw new UserFacingError("Produk tidak ditemukan atau nonaktif.");
        unitPrice = data.unitPrice ?? p.price;
        description = p.name;
      }
      if (data.kind === "LABOR" && data.serviceItemId) {
        const s = await tx.serviceItem.findUnique({ where: { id: data.serviceItemId }, select: { price: true, name: true } });
        if (!s) throw new UserFacingError("Jasa tidak ditemukan.");
        unitPrice = data.unitPrice ?? s.price;
        description = s.name;
      }
      let mechanicIds: string[] = [];
      if (data.kind === "LABOR" && inv.workOrderId) {
        mechanicIds = (await tx.workOrderMechanic.findMany({ where: { workOrderId: inv.workOrderId }, select: { userId: true } })).map((m) => m.userId);
      }
      const count = await tx.invoiceItem.count({ where: { invoiceId: inv.id } });
      const item = await tx.invoiceItem.create({
        data: {
          invoiceId: inv.id,
          kind: data.kind,
          productId: data.kind === "PART" ? data.productId : null,
          serviceItemId: data.kind === "LABOR" ? data.serviceItemId : null,
          description,
          qty: data.qty,
          unitPrice,
          mechanicIds,
          sortOrder: count,
        },
        select: { id: true },
      });
      await recalcDraft(tx, inv.id, user.role);
      return { result: item, audit: { action: "invoice.item.add", entity: "invoice", entityId: inv.id, diff: { description, qty: data.qty, unitPrice } } };
    },
  });
  if (res.ok) revalidateInvoice();
  return res;
}

export async function updateInvoiceItem(input: unknown): Promise<ActionResult<null>> {
  const res = await runAction({
    input,
    schema: updateItemSchema,
    permission: "invoice.write",
    run: async ({ tx, data, user }) => {
      const item = await tx.invoiceItem.findUnique({ where: { id: data.itemId }, select: { invoiceId: true, unitPrice: true, qty: true, discount: true } });
      if (!item) throw new UserFacingError("Item tidak ditemukan.");
      await lockDraft(tx, item.invoiceId);
      await tx.invoiceItem.update({ where: { id: data.itemId }, data: { description: data.description, qty: data.qty, unitPrice: data.unitPrice, discount: data.discount } });
      await recalcDraft(tx, item.invoiceId, user.role);
      return {
        result: null,
        audit: { action: "invoice.item.update", entity: "invoice", entityId: item.invoiceId, diff: { before: item, after: { qty: data.qty, unitPrice: data.unitPrice, discount: data.discount } } },
      };
    },
  });
  if (res.ok) revalidateInvoice();
  return res;
}

export async function removeInvoiceItem(input: unknown): Promise<ActionResult<null>> {
  const res = await runAction({
    input,
    schema: itemIdSchema,
    permission: "invoice.write",
    run: async ({ tx, data, user }) => {
      const item = await tx.invoiceItem.findUnique({ where: { id: data.itemId }, select: { invoiceId: true, description: true } });
      if (!item) throw new UserFacingError("Item tidak ditemukan.");
      await lockDraft(tx, item.invoiceId);
      await tx.invoiceItem.delete({ where: { id: data.itemId } });
      await recalcDraft(tx, item.invoiceId, user.role);
      return { result: null, audit: { action: "invoice.item.remove", entity: "invoice", entityId: item.invoiceId, diff: { description: item.description } } };
    },
  });
  if (res.ok) revalidateInvoice();
  return res;
}

export async function updateInvoiceHeader(input: unknown): Promise<ActionResult<{ total: number }>> {
  const res = await runAction({
    input,
    schema: headerSchema,
    permission: "invoice.write",
    run: async ({ tx, data, user }) => {
      const inv = await lockDraft(tx, data.invoiceId);
      const patch: { note: string | null; customerId?: string | null } = { note: data.note || null };
      if (data.customerId !== undefined && inv.source === "COUNTER") patch.customerId = data.customerId;
      await tx.invoice.update({ where: { id: inv.id }, data: patch });
      const totals = await recalcDraft(tx, inv.id, user.role, { discount: data.discount, pointsRedeemed: data.pointsRedeemed });
      return { result: { total: totals.total }, audit: { action: "invoice.update", entity: "invoice", entityId: inv.id, diff: { discount: data.discount, pointsRedeemed: data.pointsRedeemed } } };
    },
  });
  if (res.ok) revalidateInvoice();
  return res;
}

export async function issueInvoice(input: unknown): Promise<ActionResult<{ code: string; total: number }>> {
  const res = await runAction({
    input,
    schema: invoiceIdSchema,
    permission: "invoice.write",
    run: async ({ tx, data, user }) => {
      const now = new Date();
      const out = await issueDraft(tx, data.invoiceId, user, now);
      const inv = await tx.invoice.findUniqueOrThrow({ where: { id: data.invoiceId }, select: { workOrderId: true } });
      if (inv.workOrderId) {
        await addWoEvent(tx, { workOrderId: inv.workOrderId, type: "NOTE", actorId: user.id, isPublic: true, note: `Nota ${out.code} terbit: ${formatRupiah(out.total)}.` });
      }
      return { result: { code: out.code, total: out.total }, audit: { action: "invoice.issue", entity: "invoice", entityId: data.invoiceId, diff: { total: out.total } } };
    },
  });
  if (res.ok) revalidateInvoice();
  return res;
}

/** Pembayaran oleh staf: langsung ACCEPTED (SPEC 6.6). */
export async function recordPayment(input: unknown): Promise<ActionResult<{ status: string }>> {
  const res = await runAction({
    input,
    schema: recordPaymentSchema,
    permission: "payment.write",
    run: async ({ tx, data, user }) => {
      const inv = await lockInvoice(tx, data.invoiceId);
      if (inv.status === "DRAFT") throw new UserFacingError("Terbitkan nota dulu sebelum mencatat pembayaran.");
      if (inv.status === "VOID") throw new UserFacingError("Nota ini sudah dibatalkan.");
      const check = checkPaymentAmount(data.amount, inv.total, inv.paidTotal);
      if (!check.ok) throw new UserFacingError(check.reason);
      const accountId = await resolveAccount(tx, data.method, data.accountId);
      const now = new Date();
      const payment = await tx.payment.create({
        data: { invoiceId: inv.id, method: data.method, amount: data.amount, status: "ACCEPTED", accountId, submittedBy: "STAFF", receivedById: user.id, verifiedById: user.id, verifiedAt: now },
        select: { id: true },
      });
      const status = await acceptPayment(tx, { paymentId: payment.id, invoiceId: inv.id, amount: data.amount, accountId, actorId: user.id, code: inv.code, now });
      if (inv.workOrderId) await paidEvent(tx, inv.workOrderId, inv.code, status, user.id);
      return { result: { status }, audit: { action: "payment.record", entity: "invoice", entityId: inv.id, diff: { method: data.method, amount: data.amount, accountId } } };
    },
  });
  if (res.ok) revalidateInvoice();
  return res;
}

async function paidEvent(tx: Parameters<typeof addWoEvent>[0], workOrderId: string, code: string, status: string, actorId: string | null) {
  if (status === "PAID") await addWoEvent(tx, { workOrderId, type: "NOTE", actorId, isPublic: true, note: `Nota ${code} lunas. Terima kasih!` });
}

/** Terima/tolak bukti bayar pelanggan. */
export async function verifyPayment(input: unknown): Promise<ActionResult<{ status: string }>> {
  const res = await runAction({
    input,
    schema: verifyPaymentSchema,
    permission: "payment.write",
    run: async ({ tx, data, user }) => {
      const p = await tx.payment.findUnique({ where: { id: data.paymentId }, select: { id: true, invoiceId: true, status: true, amount: true, method: true } });
      if (!p) throw new UserFacingError("Pembayaran tidak ditemukan.");
      const inv = await lockInvoice(tx, p.invoiceId);
      const fresh = await tx.payment.findUniqueOrThrow({ where: { id: p.id }, select: { status: true } });
      if (fresh.status !== "PENDING_REVIEW") throw new UserFacingError("Bukti bayar ini sudah diperiksa.");
      const now = new Date();
      if (!data.accept) {
        if (data.reason.length < 3) throw new UserFacingError("Tulis alasan penolakan.");
        await tx.payment.update({ where: { id: p.id }, data: { status: "REJECTED", verifiedById: user.id, verifiedAt: now, rejectReason: data.reason } });
        if (inv.workOrderId) {
          await addWoEvent(tx, { workOrderId: inv.workOrderId, type: "NOTE", actorId: user.id, isPublic: true, note: `Bukti bayar belum bisa diterima: ${data.reason}` });
        }
        await reopenOrderAfterReject(tx, inv.id, data.reason, now);
        return { result: { status: inv.status }, audit: { action: "payment.reject", entity: "payment", entityId: p.id, diff: { reason: data.reason } } };
      }
      if (inv.status === "VOID") throw new UserFacingError("Nota ini sudah dibatalkan.");
      const check = checkPaymentAmount(p.amount, inv.total, inv.paidTotal);
      if (!check.ok) throw new UserFacingError(`${check.reason} Tolak bukti ini atau minta pelanggan menghubungi bengkel.`);
      const accountId = await resolveAccount(tx, p.method, data.accountId);
      await tx.payment.update({ where: { id: p.id }, data: { status: "ACCEPTED", accountId, verifiedById: user.id, verifiedAt: now } });
      const status = await acceptPayment(tx, { paymentId: p.id, invoiceId: inv.id, amount: p.amount, accountId, actorId: user.id, code: inv.code, now });
      if (inv.workOrderId) await paidEvent(tx, inv.workOrderId, inv.code, status, user.id);
      return { result: { status }, audit: { action: "payment.accept", entity: "payment", entityId: p.id, diff: { amount: p.amount, accountId } } };
    },
  });
  if (res.ok) revalidateInvoice();
  return res;
}

/** Void (OWNER): poin dibatalkan, pembayaran dikembalikan (REFUND), barang opsional kembali ke stok. */
export async function voidInvoice(input: unknown): Promise<ActionResult<null>> {
  const res = await runAction({
    input,
    schema: voidSchema,
    permission: "invoice.void",
    run: async ({ tx, data, user }) => {
      const inv = await voidInvoiceTx(tx, { invoiceId: data.invoiceId, reason: data.reason, returnStock: data.returnStock, actorId: user.id, now: new Date() });
      return { result: null, audit: { action: "invoice.void", entity: "invoice", entityId: inv.id, diff: { reason: data.reason, returnStock: data.returnStock, paidTotal: inv.paidTotal } } };
    },
  });
  if (res.ok) revalidateInvoice();
  return res;
}

/** Penjualan langsung: nota COUNTER diterbitkan + stok keluar + dibayar penuh dalam satu transaksi. */
export async function counterSale(input: unknown): Promise<ActionResult<{ id: string; code: string; total: number }>> {
  const res = await runAction({
    input,
    schema: counterSaleSchema,
    permission: "counter.sell",
    run: async ({ tx, data, user }) => {
      const now = new Date();
      if (data.customerId) {
        const c = await tx.customer.findUnique({ where: { id: data.customerId }, select: { id: true } });
        if (!c) throw new UserFacingError("Pelanggan tidak ditemukan.");
      }
      const draft = await createDraft(tx, { source: "COUNTER", customerId: data.customerId, actorId: user.id, now });
      const productIds = data.items.filter((i) => i.kind === "PART").map((i) => i.refId);
      const serviceIds = data.items.filter((i) => i.kind === "LABOR").map((i) => i.refId);
      const [products, services] = await Promise.all([
        tx.product.findMany({ where: { id: { in: productIds }, active: true }, select: { id: true, name: true, price: true } }),
        tx.serviceItem.findMany({ where: { id: { in: serviceIds }, active: true }, select: { id: true, name: true, price: true } }),
      ]);
      const pMap = new Map(products.map((p) => [p.id, p]));
      const sMap = new Map(services.map((s) => [s.id, s]));
      await tx.invoiceItem.createMany({
        data: data.items.map((i, idx) => {
          const ref = i.kind === "PART" ? pMap.get(i.refId) : sMap.get(i.refId);
          if (!ref) throw new UserFacingError("Ada item yang sudah tidak tersedia. Muat ulang kasir.");
          // Harga selalu dari DB, bukan dari browser.
          return {
            invoiceId: draft.id,
            kind: i.kind,
            productId: i.kind === "PART" ? ref.id : null,
            serviceItemId: i.kind === "LABOR" ? ref.id : null,
            description: ref.name,
            qty: i.qty,
            unitPrice: ref.price,
            discount: i.discount,
            sortOrder: idx,
          };
        }),
      });
      await tx.invoice.update({ where: { id: draft.id }, data: { note: data.note || null } });
      await recalcDraft(tx, draft.id, user.role, { discount: data.discount, pointsRedeemed: data.pointsRedeemed });
      const issued = await issueDraft(tx, draft.id, user, now);
      if (issued.total > 0) {
        const accountId = await resolveAccount(tx, data.method, data.accountId);
        const payment = await tx.payment.create({
          data: { invoiceId: draft.id, method: data.method, amount: issued.total, status: "ACCEPTED", accountId, submittedBy: "STAFF", receivedById: user.id, verifiedById: user.id, verifiedAt: now },
          select: { id: true },
        });
        await acceptPayment(tx, { paymentId: payment.id, invoiceId: draft.id, amount: issued.total, accountId, actorId: user.id, code: draft.code, now });
      }
      return {
        result: { id: draft.id, code: draft.code, total: issued.total },
        audit: { action: "counter.sale", entity: "invoice", entityId: draft.id, diff: { total: issued.total, method: data.method, items: data.items.length } },
      };
    },
  });
  if (res.ok) revalidateInvoice();
  return res;
}

export type CustomerHit = { id: string; name: string; phone: string; points: number };

/** Cari pelanggan untuk kasir (nama atau nomor HP, minimal 3 karakter). */
export async function findCustomers(input: unknown): Promise<ActionResult<CustomerHit[]>> {
  const parsed = customerSearchSchema.safeParse(input);
  if (!parsed.success) return { ok: true, data: [] };
  const user = await getCurrentUser();
  if (!user || !can(user.role, "counter.sell")) return { ok: false, error: "Tidak punya akses." };
  const q = parsed.data;
  const digits = q.replace(/\D/g, "");
  const phone = digits.length >= 3 ? (digits.startsWith("0") ? `62${digits.slice(1)}` : digits) : null;
  const rows = await db.customer.findMany({
    where: { OR: [{ name: { contains: q, mode: "insensitive" } }, ...(phone ? [{ phone: { contains: phone } }] : [])] },
    orderBy: { updatedAt: "desc" },
    take: 8,
    select: { id: true, name: true, phone: true },
  });
  const pts = await db.pointEntry.groupBy({ by: ["customerId"], where: { customerId: { in: rows.map((r) => r.id) } }, _sum: { delta: true } });
  const map = new Map(pts.map((p) => [p.customerId, p._sum.delta ?? 0]));
  return { ok: true, data: rows.map((r) => ({ ...r, points: map.get(r.id) ?? 0 })) };
}

/** Bukti bayar dari /s/ (publik): honeypot + rate limit + token + validasi foto. */
export async function submitPaymentProof(input: unknown): Promise<ActionResult<null>> {
  const parsed = proofSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: "Periksa lagi isian yang ditandai.", fieldErrors: z.flattenError(parsed.error).fieldErrors as Record<string, string[] | undefined> };
  }
  const data = parsed.data;
  if (data.website !== "") return { ok: false, error: "Bukti belum bisa dikirim. Muat ulang halaman." };
  if (!isTokenShape(data.token)) return { ok: false, error: "Link tidak berlaku." };
  try {
    const ip = await getClientIp();
    if (!(await hitRateLimit("proof", ip, 10, 3600))) return { ok: false, error: "Terlalu banyak percobaan. Coba lagi nanti." };
    const note = await db.$transaction(async (tx) => {
      // Pemilik link: WO (/s/) atau pesanan toko (/o/). Nota harus milik link itu.
      let owner: { type: "workorder" | "order"; id: string; label: string };
      if (data.portal === "o") {
        const order = await tx.order.findUnique({ where: { token: data.token }, select: { id: true, code: true, status: true, expiresAt: true, invoiceId: true } });
        if (!order) throw new UserFacingError("Link tidak berlaku.");
        if (order.invoiceId !== data.invoiceId) throw new UserFacingError("Nota tidak ditemukan.");
        if (effectiveOrderStatus(order.status, order.expiresAt, new Date()) !== "AWAITING_PAYMENT") throw new UserFacingError("Pesanan ini tidak sedang menunggu pembayaran.");
        owner = { type: "order", id: order.id, label: order.code };
      } else {
        const wo = await tx.workOrder.findUnique({ where: { token: data.token }, select: { id: true, tokenExpiresAt: true, vehicle: { select: { plate: true } } } });
        if (!wo || isTokenExpired(wo.tokenExpiresAt)) throw new UserFacingError("Link tidak berlaku.");
        owner = { type: "workorder", id: wo.id, label: formatPlate(wo.vehicle.plate) };
      }
      const inv = await lockInvoice(tx, data.invoiceId);
      if (owner.type === "workorder" && inv.workOrderId !== owner.id) throw new UserFacingError("Nota tidak ditemukan.");
      if (inv.status !== "UNPAID" && inv.status !== "PARTIAL") throw new UserFacingError("Nota ini tidak sedang menunggu pembayaran.");
      const pending = await tx.payment.aggregate({ where: { invoiceId: inv.id, status: "PENDING_REVIEW" }, _sum: { amount: true }, _count: true });
      if (pending._count >= 3) throw new UserFacingError("Sudah ada bukti yang menunggu diperiksa. Tunggu sebentar, ya.");
      const left = remaining(inv.total, inv.paidTotal) - (pending._sum.amount ?? 0);
      if (data.amount <= 0 || data.amount > left) throw new UserFacingError(left > 0 ? `Jumlah maksimal ${formatRupiah(left)}.` : "Sisa tagihan sudah tercakup bukti yang menunggu diperiksa.");
      // Pesanan toko dibayar penuh sekali (stok baru dikomit saat lunas).
      if (owner.type === "order" && data.amount !== left) throw new UserFacingError(`Pesanan dibayar penuh: ${formatRupiah(left)}.`);
      await confirmPhoto(tx, { mediaId: data.mediaId, ownerType: owner.type, ownerId: owner.id });
      const media = await tx.media.findUniqueOrThrow({ where: { id: data.mediaId }, select: { kind: true } });
      if (media.kind !== "PROOF") throw new UserFacingError("Foto tidak dikenal. Coba unggah ulang.");
      const payment = await tx.payment.create({
        data: { invoiceId: inv.id, method: data.method, amount: data.amount, status: "PENDING_REVIEW", proofMediaId: data.mediaId, payerName: data.payerName, submittedBy: "CUSTOMER" },
        select: { id: true },
      });
      if (owner.type === "workorder") {
        await addWoEvent(tx, { workOrderId: owner.id, type: "NOTE", actorId: null, isPublic: true, note: `Bukti ${PAYMENT_METHOD_LABEL[data.method].toLowerCase()} ${formatRupiah(data.amount)} dikirim, menunggu diperiksa.` });
      } else {
        // Menunggu diperiksa: tidak kedaluwarsa, stok tetap ditahan sampai bukti diputuskan (SPEC 6.7).
        await tx.order.update({ where: { id: owner.id }, data: { status: "PAYMENT_REVIEW", rejectReason: null } });
        await tx.stockReservation.updateMany({ where: { refType: "ORDER", refId: owner.id, status: "ACTIVE" }, data: { expiresAt: null } });
      }
      await audit(tx, { actorId: null, action: "payment.proof", entity: "payment", entityId: payment.id, diff: { invoiceId: inv.id, amount: data.amount, method: data.method, portal: data.portal }, ip });
      return notifyRoles(tx, ["OWNER", "ADMIN"], { title: "Bukti bayar masuk", body: `${owner.label}: ${formatRupiah(data.amount)} (${inv.code})`, href: "/admin/pembayaran" });
    });
    await deliverPush(note);
    revalidateInvoice();
    return { ok: true, data: null };
  } catch (error) {
    if (error instanceof UserFacingError) return { ok: false, error: error.message };
    console.error("[payment.proof]", error);
    return { ok: false, error: "Terjadi kesalahan di server. Coba lagi." };
  }
}

/** Bukti pesanan ditolak: kembali menunggu bayar dengan batas baru 24 jam, stok ditahan ulang. */
async function reopenOrderAfterReject(tx: Tx, invoiceId: string, reason: string, now: Date) {
  const order = await tx.order.findUnique({ where: { invoiceId }, select: { id: true, status: true } });
  if (!order || order.status !== "PAYMENT_REVIEW") return;
  const stillPending = await tx.payment.count({ where: { invoiceId, status: "PENDING_REVIEW" } });
  if (stillPending > 0) return;
  const expiresAt = paymentDeadline(now);
  await tx.order.update({ where: { id: order.id }, data: { status: "AWAITING_PAYMENT", expiresAt, rejectReason: reason } });
  await renewReservations(tx, order.id, expiresAt, now);
}

function revalidateInvoice() {
  revalidatePath("/admin/pesanan");
  revalidatePath("/admin/pesanan/[id]", "page");
  revalidatePath("/admin/nota");
  revalidatePath("/admin/nota/[id]", "page");
  revalidatePath("/admin/pembayaran");
  revalidatePath("/admin/wo/[id]", "page");
  revalidatePath("/admin");
}
