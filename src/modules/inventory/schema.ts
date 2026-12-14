import { z } from "zod";
import { isValidPhone } from "@/lib/phone";
import { rupiahInput } from "@/modules/invoice/schema";

const id = z.string().min(1).max(64);
const optionalText = (max: number) => z.string().trim().max(max).default("");

export const supplierSchema = z.object({
  id: id.optional(),
  name: z.string().trim().min(2, "Isi nama supplier.").max(80),
  phone: z
    .string()
    .trim()
    .max(20)
    .default("")
    .refine((v) => v === "" || isValidPhone(v), "Nomor HP belum benar."),
  address: optionalText(200),
  notes: optionalText(300),
  active: z.boolean().default(true),
});

export const purchaseLineSchema = z.object({
  productId: id,
  qty: z.coerce.number().int("Jumlah bilangan bulat.").min(1, "Minimal 1.").max(9999),
  unitCost: rupiahInput,
});

export const purchaseSchema = z.object({
  supplierId: id,
  /** Tanggal nota supplier, format YYYY-MM-DD (WIB). */
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Tanggal belum benar."),
  lines: z.array(purchaseLineSchema).min(1, "Tambahkan minimal satu barang.").max(100),
  /** Kosong = belum dibayar (utang ke supplier). */
  accountId: z.string().max(64).default(""),
  note: optionalText(300),
});

export const opnameStartSchema = z.object({ note: optionalText(200) });
export const opnameIdSchema = z.object({ opnameId: id });
export const opnameCountSchema = z.object({
  opnameId: id,
  productId: id,
  countedQty: z.coerce.number().int("Bilangan bulat.").min(0, "Tidak boleh minus.").max(99999).nullable(),
});
