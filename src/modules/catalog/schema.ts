import { z } from "zod";

// Skema formulir katalog admin. Input dari form berupa string, diubah ke Int rupiah di sini.

const rupiah = (label: string) =>
  z
    .string()
    .trim()
    .transform((v) => v.replace(/[^\d]/g, ""))
    .refine((v) => v !== "" && Number(v) <= 1_000_000_000, `Isi ${label} dalam rupiah.`)
    .transform(Number);
const wholeNumber = (label: string, max: number) =>
  z
    .string()
    .trim()
    .regex(/^\d{1,9}$/, `Isi ${label} dengan angka.`)
    .transform(Number)
    .refine((v) => v <= max, `${label} terlalu besar.`);
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Maksimal ${max} huruf.`)
    .transform((v) => v || null);

export const serviceSchema = z.object({
  id: z.string().max(64).optional(),
  name: z.string().trim().min(3, "Tulis nama jasa.").max(120),
  category: z.string().trim().min(2, "Tulis kategori.").max(60),
  kind: z.enum(["SERVICE", "PACKAGE"]).default("SERVICE"),
  price: rupiah("harga"),
  priceIsFrom: z.boolean().default(false),
  durationMin: wholeNumber("durasi", 24 * 60).refine((v) => v >= 15, "Minimal 15 menit."),
  description: optionalText(1000),
  showOnWebsite: z.boolean().default(true),
  active: z.boolean().default(true),
});
export type ServiceInput = z.input<typeof serviceSchema>;

export const productSchema = z.object({
  id: z.string().max(64).optional(),
  sku: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9-]{2,40}$/, "SKU: huruf, angka, dan tanda hubung."),
  barcode: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9-]{0,64}$/, "Barcode tidak valid.")
    .transform((v) => v || null),
  name: z.string().trim().min(3, "Tulis nama produk.").max(160),
  categoryId: z.string().min(1, "Pilih kategori.").max(64),
  brand: optionalText(60),
  compatibleGenerations: z.array(z.string().max(20)).max(10).default([]),
  unit: z.string().trim().min(1).max(12).default("pcs"),
  price: rupiah("harga jual"),
  /** Hanya OWNER yang bisa mengubah (dicek di aksi). Kosong = tidak diubah. */
  costAvg: z
    .string()
    .default("")
    .transform((v) => v.trim())
    .transform((v) => v.replace(/[^\d]/g, ""))
    .transform((v) => (v === "" ? null : Number(v))),
  minStock: wholeNumber("stok minimum", 100_000),
  weightGram: wholeNumber("berat", 1_000_000),
  description: optionalText(2000),
  showInStore: z.boolean().default(true),
  active: z.boolean().default(true),
});
export type ProductInput = z.input<typeof productSchema>;

export const stockAdjustSchema = z.object({
  productId: z.string().min(1).max(64),
  qty: z
    .string()
    .trim()
    .regex(/^-?\d{1,6}$/, "Isi selisih stok, mis. 5 atau -2.")
    .transform(Number)
    .refine((v) => v !== 0, "Selisih tidak boleh 0."),
  note: z.string().trim().min(3, "Tulis alasan penyesuaian.").max(300),
});
export type StockAdjustInput = z.input<typeof stockAdjustSchema>;

/** Slug URL dari nama: huruf kecil, angka, tanda hubung. */
export function slugify(text: string): string {
  return (
    text
      .normalize("NFKD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 80) || "item"
  );
}

/** Foto utama produk: mediaId baru dari /api/upload-sign, atau null untuk menghapus. */
export const productPhotoSchema = z.object({
  productId: z.string().min(1).max(64),
  mediaId: z.string().min(1).max(64).nullable(),
});
