import { z } from "zod";
import { isValidPhone } from "@/lib/phone";
import { MAX_CART_LINES, MAX_QTY_PER_LINE } from "./service";

export const cartLineSchema = z.object({
  productId: z.string().min(1).max(64),
  qty: z.number().int().min(1).max(MAX_QTY_PER_LINE),
});

const contactFields = {
  name: z.string().trim().min(2, "Isi nama minimal 2 huruf.").max(80, "Nama maksimal 80 huruf."),
  phone: z.string().trim().refine(isValidPhone, "Nomor HP belum benar. Contoh: 0812-3456-7890."),
  fulfillment: z.enum(["SHIP", "PICKUP"]),
  address: z.string().trim().max(300, "Alamat maksimal 300 huruf."),
  city: z.string().trim().max(80, "Maksimal 80 huruf."),
  postalCode: z
    .string()
    .trim()
    .regex(/^(\d{5})?$/, "Kode pos 5 angka."),
  notes: z.string().trim().max(300, "Catatan maksimal 300 huruf."),
};

function requireAddressWhenShipping(data: { fulfillment: "SHIP" | "PICKUP"; address: string; city: string }, ctx: z.RefinementCtx) {
  if (data.fulfillment !== "SHIP") return;
  if (data.address.length < 10) ctx.addIssue({ code: "custom", path: ["address"], message: "Isi alamat lengkap: jalan, nomor rumah, RT/RW, kelurahan." });
  if (data.city.length < 3) ctx.addIssue({ code: "custom", path: ["city"], message: "Isi kecamatan dan kota/kabupaten." });
}

/** Formulir checkout di browser. */
export const checkoutFormSchema = z.object(contactFields).superRefine(requireAddressWhenShipping);
export type CheckoutFormValues = z.infer<typeof checkoutFormSchema>;

/** Data yang diterima server action. */
export const checkoutSchema = z
  .object({
    ...contactFields,
    address: contactFields.address.default(""),
    city: contactFields.city.default(""),
    postalCode: contactFields.postalCode.default(""),
    notes: contactFields.notes.default(""),
    items: z.array(cartLineSchema).min(1, "Keranjang masih kosong.").max(MAX_CART_LINES),
    /** Honeypot: kolom tersembunyi, harus kosong. */
    website: z.string().max(200).default(""),
    startedAt: z.number().int(),
  })
  .superRefine(requireAddressWhenShipping);
