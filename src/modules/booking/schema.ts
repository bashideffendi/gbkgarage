import { z } from "zod";
import { isValidPhone } from "@/lib/phone";
import { normalizePlate } from "@/lib/plate";
import { MAX_SERVICES_PER_BOOKING, isDateKey } from "./service";

const currentYear = new Date().getFullYear();

const dateKey = z.string().refine(isDateKey, "Pilih tanggal.");
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Pilih jam.");

export const bookingContactFields = {
  name: z.string().trim().min(2, "Isi nama minimal 2 huruf.").max(80, "Nama maksimal 80 huruf."),
  phone: z.string().trim().refine(isValidPhone, "Nomor HP belum benar. Contoh: 0812-3456-7890."),
  plate: z
    .string()
    .trim()
    .refine((v) => normalizePlate(v) !== null, "Plat belum benar. Contoh: AD 1234 XY."),
  generation: z.string().trim().min(1, "Pilih generasi Sirion.").max(40),
  year: z
    .string()
    .trim()
    .refine((v) => v === "" || (/^\d{4}$/.test(v) && Number(v) >= 1990 && Number(v) <= currentYear + 1), "Tahun 4 angka, mis. 2012."),
};

const requestFields = {
  serviceIds: z.array(z.string().min(1).max(64)).max(MAX_SERVICES_PER_BOOKING, `Maksimal ${MAX_SERVICES_PER_BOOKING} layanan.`),
  complaint: z.string().trim().max(500, "Keluhan maksimal 500 huruf."),
  date: dateKey,
  time,
};

function requireServiceOrComplaint(data: { serviceIds: string[]; complaint: string }, ctx: z.RefinementCtx) {
  if (data.serviceIds.length === 0 && data.complaint.length < 5) {
    ctx.addIssue({ code: "custom", path: ["serviceIds"], message: "Pilih minimal satu layanan, atau tulis keluhan mobilmu." });
  }
}

/** Formulir booking publik di browser. */
export const bookingFormSchema = z.object({ ...requestFields, ...bookingContactFields }).superRefine(requireServiceOrComplaint);
export type BookingFormValues = z.infer<typeof bookingFormSchema>;

/** Data yang diterima server action booking publik. */
export const publicBookingSchema = z
  .object({
    ...requestFields,
    ...bookingContactFields,
    complaint: requestFields.complaint.default(""),
    year: bookingContactFields.year.default(""),
    /** Honeypot: kolom tersembunyi, harus kosong. */
    website: z.string().max(200).default(""),
    startedAt: z.number().int(),
  })
  .superRefine(requireServiceOrComplaint);

/** Booking yang dibuat tim dari dashboard: langsung terkonfirmasi. */
export const adminBookingSchema = z
  .object({ ...requestFields, ...bookingContactFields, complaint: requestFields.complaint.default(""), year: bookingContactFields.year.default("") })
  .superRefine(requireServiceOrComplaint);
export type AdminBookingValues = z.input<typeof adminBookingSchema>;

export const bookingIdSchema = z.object({ id: z.string().min(1).max(64) });

export const cancelBookingSchema = z.object({
  id: z.string().min(1).max(64),
  reason: z.string().trim().min(3, "Tulis alasan singkat.").max(200, "Alasan maksimal 200 huruf."),
});

export const rescheduleBookingSchema = z.object({ id: z.string().min(1).max(64), date: dateKey, time });

export const slotsForDateSchema = z.object({ date: dateKey, excludeBookingId: z.string().max(64).optional() });
