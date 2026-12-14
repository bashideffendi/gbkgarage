import { z } from "zod";
import { SAMPLE_FLAGS, type SampleFlag } from "@/lib/labels";

// Nilai Setting yang dipakai lintas fitur. Data bisnis ada di sini, bukan di komponen (SPEC 12.1).

export const SETTING_KEYS = {
  sampleFlags: "sample.flags",
  business: "business.profile",
  schedule: "booking.schedule",
  bank: "payment.accounts",
  brand: "brand",
  generations: "vehicle.generations",
  waTemplates: "wa.templates",
  inspectionTemplate: "inspection.template",
} as const;

const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Format jam HH:MM");

export const sampleFlagsSchema = z.array(z.enum(SAMPLE_FLAGS as [SampleFlag, ...SampleFlag[]]));

export const businessProfileSchema = z.object({
  name: z.string().min(1),
  fullName: z.string().min(1),
  address: z.string().min(1),
  city: z.string().min(1),
  mapsUrl: z.url().nullable(),
  /** Nomor WA bengkel (62…). null = belum diatur, tombol WA dinonaktifkan. */
  waNumber: z.string().regex(/^628\d{7,11}$/).nullable(),
});

export const scheduleSchema = z.object({
  /** Index 0 = Minggu … 6 = Sabtu. open/close null = tutup. */
  days: z
    .array(
      z.object({
        open: hhmm.nullable(),
        close: hhmm.nullable(),
        breaks: z.array(z.object({ start: hhmm, end: hhmm })),
      }),
    )
    .length(7),
  slotMinutes: z.number().int().min(15).max(240),
  capacityPerSlot: z.number().int().min(1).max(20),
  minLeadMinutes: z.number().int().min(0),
  maxDaysAhead: z.number().int().min(1).max(180),
});

export const bankSchema = z.object({
  accounts: z.array(z.object({ bank: z.string().min(1), number: z.string().min(1), holder: z.string().min(1) })),
  qrisMediaKey: z.string().nullable(),
});

export const brandSchema = z.object({
  wordmark: z.string().min(1),
  logoMediaKey: z.string().nullable(),
  primaryColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
});

export const generationsSchema = z.array(
  z.object({ code: z.string().min(1), label: z.string().min(1), fromYear: z.number().int(), toYear: z.number().int().nullable() }),
);

export type BusinessProfile = z.infer<typeof businessProfileSchema>;
export type Schedule = z.infer<typeof scheduleSchema>;
export type BankSettings = z.infer<typeof bankSchema>;
export type BrandSettings = z.infer<typeof brandSchema>;
export type Generation = z.infer<typeof generationsSchema>[number];
