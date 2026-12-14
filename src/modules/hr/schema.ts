import { z } from "zod";
import { normalizePhone } from "@/lib/phone";
import { isDateKey } from "@/modules/finance/service";
import { rupiahInput } from "@/modules/invoice/schema";

const id = z.string().min(1).max(64);
const dateKey = z.string().refine(isDateKey, "Tanggal belum benar.");
const month = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Pilih bulan.");

export const employeeSchema = z.object({
  id: id.optional(),
  name: z.string().trim().min(2, "Isi nama.").max(80),
  phone: z
    .string()
    .trim()
    .max(20)
    .default("")
    .transform((v, ctx) => {
      if (!v) return null;
      const n = normalizePhone(v);
      if (!n) ctx.addIssue({ code: "custom", message: "Nomor HP belum benar." });
      return n;
    }),
  position: z.string().trim().min(2, "Isi jabatan.").max(40),
  userId: z.string().max(64).default(""),
  baseSalary: rupiahInput,
  /** Persen komisi jasa, mis. "10" atau "7,5". Disimpan sebagai basis poin. */
  commissionPct: z
    .union([z.string(), z.number()])
    .transform((v) => Number(String(v).replace(",", ".") || 0))
    .pipe(z.number().min(0, "Minimal 0%.").max(50, "Maksimal 50%.")),
  joinedAt: dateKey,
  active: z.boolean().default(true),
});

export const clockSchema = z.object({ action: z.enum(["in", "out"]) });

export const attendanceEditSchema = z.object({
  employeeId: id,
  date: dateKey,
  status: z.enum(["PRESENT", "LEAVE", "SICK", "ABSENT", "OFF"]),
  checkIn: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).or(z.literal("")).default(""),
  checkOut: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).or(z.literal("")).default(""),
  note: z.string().trim().min(3, "Tulis alasan koreksi.").max(200),
});

export const advanceSchema = z.object({
  employeeId: id,
  date: dateKey,
  amount: rupiahInput.pipe(z.number().int().min(1, "Isi jumlah lebih dari 0.")),
  accountId: id,
  note: z.string().trim().max(200).default(""),
});

export const payrollDraftSchema = z.object({ month });
export const payrollUpdateSchema = z.object({ id, bonus: rupiahInput, note: z.string().trim().max(200).default("") });
export const payrollPaySchema = z.object({ id, accountId: id });
export const payrollIdSchema = z.object({ id });
