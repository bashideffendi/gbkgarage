"use server";

import { revalidatePath } from "next/cache";
import { runAction, type ActionResult } from "@/lib/action";
import type { Tx } from "@/lib/db";
import { UserFacingError } from "@/lib/errors";
import { can } from "@/lib/rbac";
import { adjustStock } from "@/lib/stock";
import { z } from "zod";
import { parseStockCsv } from "./csv";
import { confirmPhoto } from "@/modules/media/store";
import { productPhotoSchema, productSchema, serviceSchema, slugify, stockAdjustSchema } from "./schema";

// Katalog jasa & produk (SPEC F2). Harga modal hanya diubah OWNER; selebihnya OWNER/ADMIN.

async function uniqueSlug(tx: Tx, table: "serviceItem" | "product", base: string, selfId?: string) {
  const root = slugify(base);
  for (let i = 0; i < 50; i++) {
    const slug = i === 0 ? root : `${root}-${i + 1}`;
    const existing =
      table === "serviceItem"
        ? await tx.serviceItem.findUnique({ where: { slug }, select: { id: true } })
        : await tx.product.findUnique({ where: { slug }, select: { id: true } });
    if (!existing || existing.id === selfId) return slug;
  }
  throw new UserFacingError("Nama terlalu mirip dengan item lain. Ubah sedikit namanya.");
}

export async function saveService(input: unknown): Promise<ActionResult<{ id: string }>> {
  const res = await runAction({
    input,
    schema: serviceSchema,
    permission: "catalog.write",
    run: async ({ tx, data }) => {
      const { id, ...fields } = data;
      if (id) {
        const before = await tx.serviceItem.findUnique({ where: { id } });
        if (!before) throw new UserFacingError("Jasa tidak ditemukan.");
        const slug = before.name === fields.name ? before.slug : await uniqueSlug(tx, "serviceItem", fields.name, id);
        await tx.serviceItem.update({ where: { id }, data: { ...fields, slug } });
        return { result: { id }, audit: { action: "service.update", entity: "service", entityId: id, diff: { before: { price: before.price, active: before.active }, after: fields } } };
      }
      const slug = await uniqueSlug(tx, "serviceItem", fields.name);
      const created = await tx.serviceItem.create({ data: { ...fields, slug }, select: { id: true } });
      return { result: created, audit: { action: "service.create", entity: "service", entityId: created.id, diff: fields } };
    },
  });
  if (res.ok) revalidateCatalog();
  return res;
}

export async function saveProduct(input: unknown): Promise<ActionResult<{ id: string }>> {
  const res = await runAction({
    input,
    schema: productSchema,
    permission: "catalog.write",
    run: async ({ tx, data, user }) => {
      const { id, costAvg, ...fields } = data;
      const canCost = can(user.role, "stock.adjust");
      const category = await tx.productCategory.findUnique({ where: { id: fields.categoryId }, select: { id: true } });
      if (!category) throw new UserFacingError("Kategori tidak ditemukan.");
      const dup = await tx.product.findFirst({
        where: { id: id ? { not: id } : undefined, OR: [{ sku: fields.sku }, ...(fields.barcode ? [{ barcode: fields.barcode }] : [])] },
        select: { sku: true, barcode: true },
      });
      if (dup) throw new UserFacingError(dup.sku === fields.sku ? `SKU ${fields.sku} sudah dipakai.` : "Barcode ini sudah dipakai produk lain.");
      const costPatch = canCost && costAvg !== null ? { costAvg } : {};
      if (id) {
        const before = await tx.product.findUnique({ where: { id }, select: { name: true, slug: true, price: true, costAvg: true } });
        if (!before) throw new UserFacingError("Produk tidak ditemukan.");
        const slug = before.name === fields.name ? before.slug : await uniqueSlug(tx, "product", fields.name, id);
        await tx.product.update({ where: { id }, data: { ...fields, ...costPatch, slug } });
        return {
          result: { id },
          audit: {
            action: "product.update",
            entity: "product",
            entityId: id,
            diff: { before: { price: before.price, ...(canCost ? { costAvg: before.costAvg } : {}) }, after: { ...fields, ...costPatch } },
          },
        };
      }
      const slug = await uniqueSlug(tx, "product", fields.name);
      const created = await tx.product.create({ data: { ...fields, ...costPatch, slug }, select: { id: true } });
      return { result: created, audit: { action: "product.create", entity: "product", entityId: created.id, diff: { ...fields, ...costPatch } } };
    },
  });
  if (res.ok) revalidateCatalog();
  return res;
}

/** Ganti atau hapus foto utama produk. Foto baru jadi yang pertama di `mediaIds` (dipakai toko & dashboard). */
export async function setProductPhoto(input: unknown): Promise<ActionResult<{ mediaIds: string[] }>> {
  const res = await runAction({
    input,
    schema: productPhotoSchema,
    permission: "catalog.write",
    timeoutMs: 20_000,
    run: async ({ tx, data }) => {
      const product = await tx.product.findUnique({ where: { id: data.productId }, select: { id: true, mediaIds: true } });
      if (!product) throw new UserFacingError("Produk tidak ditemukan.");
      let mediaIds: string[];
      if (data.mediaId) {
        await confirmPhoto(tx, { mediaId: data.mediaId, ownerType: "product", ownerId: product.id });
        mediaIds = [data.mediaId, ...product.mediaIds.filter((id) => id !== data.mediaId)].slice(0, 5);
      } else {
        mediaIds = product.mediaIds.slice(1);
      }
      await tx.product.update({ where: { id: product.id }, data: { mediaIds } });
      return {
        result: { mediaIds },
        audit: { action: data.mediaId ? "product.photo" : "product.photo.remove", entity: "product", entityId: product.id },
      };
    },
  });
  if (res.ok) revalidateCatalog();
  return res;
}

/** Penyesuaian stok manual (OWNER). Lewat lib/stock agar StockMovement tercatat dan stok tidak minus. */
export async function adjustProductStock(input: unknown): Promise<ActionResult<{ onHand: number }>> {
  const res = await runAction({
    input,
    schema: stockAdjustSchema,
    permission: "stock.adjust",
    run: async ({ tx, data, user }) => {
      await adjustStock(tx, { productId: data.productId, qty: data.qty, type: "ADJUSTMENT", note: data.note, actorId: user.id });
      const p = await tx.product.findUniqueOrThrow({ where: { id: data.productId }, select: { onHand: true } });
      return { result: { onHand: p.onHand }, audit: { action: "stock.adjust", entity: "product", entityId: data.productId, diff: { qty: data.qty, note: data.note } } };
    },
  });
  if (res.ok) revalidateCatalog();
  return res;
}

const importSchema = z.object({ csv: z.string().min(1, "Pilih file CSV.").max(1_000_000, "File maksimal 1 MB."), apply: z.boolean().default(false) });

export type ImportSummary = {
  create: number;
  update: number;
  stockChanges: number;
  errors: Array<{ line: number; message: string }>;
  applied: boolean;
};

/**
 * Impor stok awal dari CSV (OWNER, [T14]). Tanpa `apply` hanya pratinjau.
 * Saat diterapkan: produk dibuat/diperbarui per SKU, dan stok disetel ke angka di file lewat adjustStock (ADJUSTMENT).
 * Semua-atau-tidak: kalau ada satu baris salah, tidak ada yang ditulis.
 */
export async function importStockCsv(input: unknown): Promise<ActionResult<ImportSummary>> {
  const res = await runAction({
    input,
    schema: importSchema,
    permission: "stock.import",
    timeoutMs: 60_000,
    run: async ({ tx, data, user }) => {
      const { rows, errors } = parseStockCsv(data.csv);
      if (rows.length === 0 && errors.length === 0) errors.push({ line: 1, message: "Tidak ada baris data." });
      const existing = await tx.product.findMany({ where: { sku: { in: rows.map((r) => r.sku) } }, select: { id: true, sku: true, onHand: true } });
      const bySku = new Map(existing.map((p) => [p.sku, p]));
      // Barcode tidak boleh bentrok dengan produk lain.
      const barcodes = rows.flatMap((r) => (r.barcode ? [r.barcode] : []));
      const owners = await tx.product.findMany({ where: { barcode: { in: barcodes } }, select: { sku: true, barcode: true } });
      for (const o of owners) {
        const row = rows.find((r) => r.barcode === o.barcode);
        if (row && row.sku !== o.sku) errors.push({ line: row.line, message: `Barcode ${o.barcode} sudah dipakai ${o.sku}.` });
      }
      const stockChanges = rows.filter((r) => r.qty !== (bySku.get(r.sku)?.onHand ?? 0)).length;
      const summary: ImportSummary = { create: rows.filter((r) => !bySku.has(r.sku)).length, update: rows.filter((r) => bySku.has(r.sku)).length, stockChanges, errors, applied: false };
      if (!data.apply || errors.length > 0) return { result: summary, audit: null };

      const categories = new Map<string, string>();
      for (const row of rows) {
        const categoryId = await categoryFor(tx, categories, row.category);
        const fields = {
          name: row.name,
          price: row.price,
          categoryId,
          ...(row.cost !== null ? { costAvg: row.cost } : {}),
          ...(row.minStock !== null ? { minStock: row.minStock } : {}),
          ...(row.barcode ? { barcode: row.barcode } : {}),
          ...(row.unit ? { unit: row.unit } : {}),
        };
        const found = bySku.get(row.sku);
        const product = found
          ? await tx.product.update({ where: { id: found.id }, data: fields, select: { id: true, onHand: true } })
          : await tx.product.create({ data: { ...fields, sku: row.sku, slug: await uniqueSlug(tx, "product", row.name) }, select: { id: true, onHand: true } });
        const delta = row.qty - product.onHand;
        if (delta !== 0) await adjustStock(tx, { productId: product.id, qty: delta, type: "ADJUSTMENT", note: `Impor stok awal (CSV baris ${row.line})`, actorId: user.id });
      }
      return {
        result: { ...summary, applied: true },
        audit: { action: "stock.import", entity: "product", entityId: null, diff: { create: summary.create, update: summary.update, stockChanges } },
      };
    },
  });
  if (res.ok && res.data.applied) revalidateCatalog();
  return res;
}

async function categoryFor(tx: Tx, cache: Map<string, string>, name: string): Promise<string> {
  const slug = slugify(name);
  const hit = cache.get(slug);
  if (hit) return hit;
  const cat = await tx.productCategory.upsert({ where: { slug }, create: { name, slug }, update: {}, select: { id: true } });
  cache.set(slug, cat.id);
  return cat.id;
}

function revalidateCatalog() {
  revalidatePath("/admin/katalog");
  revalidatePath("/");
  revalidatePath("/layanan");
  revalidatePath("/booking");
  revalidatePath("/toko");
  revalidatePath("/toko/p/[slug]", "page");
}
