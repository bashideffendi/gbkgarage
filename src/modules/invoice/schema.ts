import { z } from "zod";

const id = z.string().min(1).max(64);
/** Rupiah dari input teks/angka: "Rp1.250.000" → 1250000. */
export const rupiahInput = z
  .union([z.number(), z.string()])
  .transform((v) => (typeof v === "number" ? v : Number(v.replace(/[^\d]/g, "") || "0")))
  .pipe(z.number().int("Isi angka rupiah.").min(0).max(1_000_000_000));
const qty = z.coerce.number().int("Jumlah harus bilangan bulat.").min(1, "Minimal 1.").max(9999);
const method = z.enum(["CASH", "TRANSFER", "QRIS"]);

export const fromWoSchema = z.object({ workOrderId: id });

export const addItemSchema = z.object({
  invoiceId: id,
  kind: z.enum(["LABOR", "PART"]),
  serviceItemId: id.optional(),
  productId: id.optional(),
  description: z.string().trim().min(2, "Tulis nama item.").max(200),
  qty: qty.default(1),
  unitPrice: rupiahInput.optional(),
});

export const updateItemSchema = z.object({
  itemId: id,
  description: z.string().trim().min(2).max(200),
  qty,
  unitPrice: rupiahInput,
  discount: rupiahInput.default(0),
});

export const itemIdSchema = z.object({ itemId: id });

export const headerSchema = z.object({
  invoiceId: id,
  discount: rupiahInput.default(0),
  pointsRedeemed: z.coerce.number().int().min(0).max(10_000_000).default(0),
  note: z.string().trim().max(500).default(""),
  customerId: id.nullable().optional(),
});

export const invoiceIdSchema = z.object({ invoiceId: id });

export const recordPaymentSchema = z.object({
  invoiceId: id,
  method,
  amount: rupiahInput,
  accountId: id.optional(),
});

export const verifyPaymentSchema = z.object({
  paymentId: id,
  accept: z.boolean(),
  accountId: id.optional(),
  reason: z.string().trim().max(300).default(""),
});

export const voidSchema = z.object({
  invoiceId: id,
  reason: z.string().trim().min(5, "Tulis alasan pembatalan.").max(300),
  returnStock: z.boolean().default(false),
});

export const counterSaleSchema = z.object({
  customerId: id.nullable().default(null),
  items: z
    .array(
      z.object({
        kind: z.enum(["LABOR", "PART"]),
        refId: id,
        qty,
        discount: rupiahInput.default(0),
      }),
    )
    .min(1, "Keranjang masih kosong.")
    .max(100),
  discount: rupiahInput.default(0),
  pointsRedeemed: z.coerce.number().int().min(0).default(0),
  method,
  accountId: id.optional(),
  note: z.string().trim().max(300).default(""),
});
export type CounterSaleInput = z.input<typeof counterSaleSchema>;

export const finishWoSchema = z.object({ workOrderId: id, unpaid: z.boolean().default(false) });

/** Bukti bayar dari /s/ (publik). */
export const proofSchema = z.object({
  /** "s" = link servis (/s/), "o" = link pesanan toko (/o/). */
  portal: z.enum(["s", "o"]).default("s"),
  token: z.string().min(10).max(100),
  invoiceId: id,
  mediaId: id,
  method: z.enum(["TRANSFER", "QRIS"]),
  amount: rupiahInput,
  payerName: z.string().trim().min(2, "Tulis nama pengirim.").max(80),
  website: z.string().max(200).default(""),
});

export const customerSearchSchema = z.string().trim().min(3).max(40);
