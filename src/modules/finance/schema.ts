import { z } from "zod";
import { rupiahInput } from "@/modules/invoice/schema";
import { isDateKey } from "./service";

const id = z.string().min(1).max(64);
const dateKey = z.string().refine(isDateKey, "Tanggal belum benar.");
const amount = rupiahInput.pipe(z.number().int().min(1, "Isi jumlah lebih dari 0."));

export const expenseSchema = z.object({
  date: dateKey,
  categoryId: id,
  accountId: id,
  amount,
  note: z.string().trim().max(200).default(""),
});

export const voidExpenseSchema = z.object({ expenseId: id, reason: z.string().trim().min(3, "Tulis alasan pembatalan.").max(200) });

export const transferSchema = z
  .object({ fromId: id, toId: id, amount, date: dateKey, note: z.string().trim().max(200).default("") })
  .refine((v) => v.fromId !== v.toId, { path: ["toId"], message: "Pilih akun tujuan yang berbeda." });

export const accountSchema = z.object({
  id: id.optional(),
  name: z.string().trim().min(2, "Isi nama akun.").max(60),
  kind: z.enum(["CASH", "BANK"]),
  accountNumber: z.string().trim().max(40).default(""),
  active: z.boolean().default(true),
});

/** Penyesuaian saldo (mis. saldo awal, selisih hitung kas). Arah dari tanda: target saldo dihitung di server. */
export const adjustBalanceSchema = z.object({
  accountId: id,
  /** Saldo sebenarnya sekarang (hasil hitung uang/cek rekening). */
  actual: rupiahInput,
  note: z.string().trim().min(3, "Tulis alasan, mis. saldo awal.").max(200),
});

export const categorySchema = z.object({ id: id.optional(), name: z.string().trim().min(2, "Isi nama kategori.").max(40), active: z.boolean().default(true) });
