"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { runAction, UserFacingError, type ActionResult } from "@/lib/action";
import { wibToUtc } from "@/lib/date";
import { normalizePhone } from "@/lib/phone";
import { notifyRoles } from "@/modules/notify/service";
import { opnameCountSchema, opnameIdSchema, opnameStartSchema, purchaseSchema, supplierSchema } from "./schema";
import { approveOpnameTx, lockOpname, payPurchase, recordPurchase, startOpname } from "./store";

// Supplier, pembelian (OWNER, T11), opname (ADMIN menghitung, OWNER menyetujui). Zod → izin → transaksi → audit.

export async function saveSupplier(input: unknown): Promise<ActionResult<{ id: string }>> {
  const res = await runAction({
    input,
    schema: supplierSchema,
    permission: "purchase.manage",
    run: async ({ tx, data }) => {
      const values = { name: data.name, phone: data.phone ? normalizePhone(data.phone) : null, address: data.address || null, notes: data.notes || null, active: data.active };
      const row = data.id
        ? await tx.supplier.update({ where: { id: data.id }, data: values, select: { id: true } })
        : await tx.supplier.create({ data: values, select: { id: true } });
      return { result: row, audit: { action: data.id ? "supplier.update" : "supplier.create", entity: "supplier", entityId: row.id, diff: { name: data.name, active: data.active } } };
    },
  });
  if (res.ok) {
    revalidatePath("/admin/supplier");
    revalidatePath("/admin/pembelian/baru");
  }
  return res;
}

export async function createPurchase(input: unknown): Promise<ActionResult<{ id: string; code: string }>> {
  const res = await runAction({
    input,
    schema: purchaseSchema,
    permission: "purchase.manage",
    timeoutMs: 20_000,
    run: async ({ tx, data, user }) => {
      const date = wibToUtc(data.date, "12:00");
      const now = new Date();
      if (date.getTime() > now.getTime() + 24 * 3600_000) throw new UserFacingError("Tanggal pembelian tidak boleh di masa depan.");
      const out = await recordPurchase(tx, { supplierId: data.supplierId, date, lines: data.lines, accountId: data.accountId || null, note: data.note || null, actorId: user.id, now });
      return {
        result: { id: out.id, code: out.code },
        audit: { action: "purchase.create", entity: "purchase", entityId: out.id, diff: { code: out.code, total: out.total, lines: data.lines.length, paid: !!data.accountId } },
      };
    },
  });
  if (res.ok) revalidateStock();
  return res;
}

export async function markPurchasePaid(input: unknown): Promise<ActionResult<null>> {
  const res = await runAction({
    input,
    schema: z.object({ purchaseId: z.string().min(1).max(64), accountId: z.string().min(1, "Pilih akun kas.").max(64) }),
    permission: "purchase.manage",
    run: async ({ tx, data, user }) => {
      const p = await payPurchase(tx, { purchaseId: data.purchaseId, accountId: data.accountId, actorId: user.id, now: new Date() });
      return { result: null, audit: { action: "purchase.pay", entity: "purchase", entityId: p.id, diff: { total: p.total, accountId: data.accountId } } };
    },
  });
  if (res.ok) revalidatePath("/admin/pembelian", "layout");
  return res;
}

export async function beginOpname(input: unknown): Promise<ActionResult<{ id: string }>> {
  const res = await runAction({
    input,
    schema: opnameStartSchema,
    permission: "stock.opname",
    timeoutMs: 20_000,
    run: async ({ tx, data, user }) => {
      const o = await startOpname(tx, { note: data.note || null, actorId: user.id, now: new Date() });
      return { result: { id: o.id }, audit: { action: "opname.start", entity: "opname", entityId: o.id, diff: { code: o.code } } };
    },
  });
  if (res.ok) revalidatePath("/admin/stok");
  return res;
}

/** Simpan hasil hitung satu part (null = batal hitung). Dipanggil berulang dari HP, jadi tanpa revalidate halaman. */
export async function recordOpnameCount(input: unknown): Promise<ActionResult<null>> {
  return runAction({
    input,
    schema: opnameCountSchema,
    permission: "stock.opname",
    run: async ({ tx, data }) => {
      const o = await lockOpname(tx, data.opnameId);
      if (o.status !== "OPEN") throw new UserFacingError("Opname ini sudah diajukan. Hitungan tidak bisa diubah.");
      const item = await tx.stockOpnameItem.findUnique({ where: { opnameId_productId: { opnameId: o.id, productId: data.productId } }, select: { id: true, countedQty: true } });
      if (!item) throw new UserFacingError("Part ini tidak ada di daftar opname.");
      await tx.stockOpnameItem.update({ where: { id: item.id }, data: { countedQty: data.countedQty, countedAt: data.countedQty === null ? null : new Date() } });
      return { result: null, audit: { action: "opname.count", entity: "opname", entityId: o.id, diff: { productId: data.productId, from: item.countedQty, to: data.countedQty } } };
    },
  });
}

export async function submitOpname(input: unknown): Promise<ActionResult<null>> {
  const res = await runAction({
    input,
    schema: opnameIdSchema,
    permission: "stock.opname",
    run: async ({ tx, data }) => {
      const o = await lockOpname(tx, data.opnameId);
      if (o.status !== "OPEN") throw new UserFacingError("Opname ini sudah diajukan.");
      const counted = await tx.stockOpnameItem.count({ where: { opnameId: o.id, countedQty: { not: null } } });
      if (counted === 0) throw new UserFacingError("Belum ada part yang dihitung.");
      await tx.stockOpname.update({ where: { id: o.id }, data: { status: "SUBMITTED", submittedAt: new Date() } });
      const note = await notifyRoles(tx, ["OWNER"], { title: `Opname ${o.code} diajukan`, body: `${counted} part dihitung. Periksa selisihnya.`, href: `/admin/stok/opname/${o.id}` });
      return { result: null, audit: { action: "opname.submit", entity: "opname", entityId: o.id, diff: { counted } }, push: note };
    },
  });
  if (res.ok) revalidateStock();
  return res;
}

/** OWNER mengembalikan opname ke penghitung untuk dihitung ulang. */
export async function reopenOpname(input: unknown): Promise<ActionResult<null>> {
  const res = await runAction({
    input,
    schema: opnameIdSchema,
    permission: "opname.approve",
    run: async ({ tx, data }) => {
      const o = await lockOpname(tx, data.opnameId);
      if (o.status !== "SUBMITTED") throw new UserFacingError("Opname ini tidak sedang menunggu persetujuan.");
      await tx.stockOpname.update({ where: { id: o.id }, data: { status: "OPEN", submittedAt: null } });
      return { result: null, audit: { action: "opname.reopen", entity: "opname", entityId: o.id } };
    },
  });
  if (res.ok) revalidateStock();
  return res;
}

export async function approveOpname(input: unknown): Promise<ActionResult<{ adjusted: number }>> {
  const res = await runAction({
    input,
    schema: opnameIdSchema,
    permission: "opname.approve",
    timeoutMs: 30_000,
    run: async ({ tx, data, user }) => {
      const out = await approveOpnameTx(tx, { opnameId: data.opnameId, actorId: user.id, now: new Date() });
      return { result: { adjusted: out.adjusted }, audit: { action: "opname.approve", entity: "opname", entityId: out.id, diff: { adjusted: out.adjusted, net: out.net } } };
    },
  });
  if (res.ok) revalidateStock();
  return res;
}

export async function cancelOpname(input: unknown): Promise<ActionResult<null>> {
  const res = await runAction({
    input,
    schema: opnameIdSchema,
    permission: "stock.opname",
    run: async ({ tx, data }) => {
      const o = await lockOpname(tx, data.opnameId);
      if (o.status !== "OPEN" && o.status !== "SUBMITTED") throw new UserFacingError("Opname ini sudah selesai.");
      await tx.stockOpname.update({ where: { id: o.id }, data: { status: "CANCELLED", finishedAt: new Date() } });
      return { result: null, audit: { action: "opname.cancel", entity: "opname", entityId: o.id } };
    },
  });
  if (res.ok) revalidateStock();
  return res;
}

function revalidateStock() {
  revalidatePath("/admin/stok", "layout");
  revalidatePath("/admin/pembelian", "layout");
  revalidatePath("/admin/katalog");
  revalidatePath("/admin");
  revalidatePath("/toko");
}
