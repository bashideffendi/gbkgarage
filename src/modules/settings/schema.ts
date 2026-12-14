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

// ── Form Pengaturan (F7, D63) ──

const optionalUrl = z
  .string()
  .trim()
  .max(500)
  .transform((v) => (v === "" ? null : v))
  .pipe(z.url("Link tidak valid.").nullable());

export const businessFormSchema = z.object({
  name: z.string().trim().min(2, "Isi nama singkat.").max(60),
  fullName: z.string().trim().min(2, "Isi nama lengkap.").max(120),
  address: z.string().trim().min(5, "Isi alamat.").max(300),
  city: z.string().trim().min(2, "Isi kota.").max(80),
  mapsUrl: optionalUrl,
  /** Nomor mentah; dinormalisasi ke 62… di action. Kosong = belum ada. */
  waNumber: z.string().trim().max(20),
});

const minutes = (v: string) => {
  const [h, m] = v.split(":").map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
};

export const scheduleFormSchema = scheduleSchema.superRefine((s, ctx) => {
  s.days.forEach((d, i) => {
    if ((d.open === null) !== (d.close === null)) {
      ctx.addIssue({ code: "custom", path: ["days", i], message: "Isi jam buka dan tutup, atau tandai tutup." });
      return;
    }
    if (d.open === null || d.close === null) return;
    if (minutes(d.open) >= minutes(d.close)) ctx.addIssue({ code: "custom", path: ["days", i], message: "Jam tutup harus setelah jam buka." });
    for (const b of d.breaks) {
      if (minutes(b.start) >= minutes(b.end) || minutes(b.start) < minutes(d.open) || minutes(b.end) > minutes(d.close)) {
        ctx.addIssue({ code: "custom", path: ["days", i], message: "Jam istirahat harus di dalam jam buka." });
      }
    }
  });
  if (s.days.every((d) => d.open === null)) ctx.addIssue({ code: "custom", path: ["days"], message: "Minimal satu hari buka." });
});

export const bankFormSchema = z.object({
  accounts: z
    .array(
      z.object({
        bank: z.string().trim().min(2, "Isi nama bank.").max(40),
        number: z.string().trim().regex(/^[0-9 -]{5,30}$/, "Nomor rekening hanya angka."),
        holder: z.string().trim().min(2, "Isi atas nama.").max(80),
      }),
    )
    .max(5),
  /** mediaId QRIS baru (sudah diunggah), "keep" = tetap, "remove" = hapus. */
  qris: z.union([z.literal("keep"), z.literal("remove"), z.string().min(10).max(40)]),
});

export const generationFormSchema = z.object({
  items: z
    .array(
      z.object({
        code: z.string().trim().regex(/^[A-Za-z0-9_-]{1,20}$/, "Kode huruf/angka tanpa spasi."),
        label: z.string().trim().min(2).max(60),
        fromYear: z.number().int().min(1990).max(2100),
        toYear: z.number().int().min(1990).max(2100).nullable(),
      }),
    )
    .min(1, "Minimal satu generasi.")
    .max(20),
});

export const waTemplateFormSchema = z.object({
  key: z.string().min(1).max(60),
  /** null = kembalikan ke teks bawaan. */
  text: z.string().trim().min(10, "Teks terlalu pendek.").max(1000).nullable(),
});

export const sampleFlagFormSchema = z.object({ flag: z.enum(SAMPLE_FLAGS as [SampleFlag, ...SampleFlag[]]) });

export const createUserSchema = z.object({
  name: z.string().trim().min(2, "Isi nama.").max(80),
  email: z.email("Email tidak valid.").trim().toLowerCase(),
  role: z.enum(["OWNER", "ADMIN", "MEKANIK"]),
});

export const updateUserSchema = z.object({
  id: z.string().min(1).max(60),
  role: z.enum(["OWNER", "ADMIN", "MEKANIK"]).optional(),
  active: z.boolean().optional(),
});

export const userIdSchema = z.object({ id: z.string().min(1).max(60) });

export const changePasswordSchema = z
  .object({
    current: z.string().min(1, "Isi kata sandi lama."),
    next: z.string().min(10, "Minimal 10 karakter.").max(128),
    confirm: z.string(),
  })
  .refine((v) => v.next === v.confirm, { path: ["confirm"], message: "Ulangi kata sandi yang sama." })
  .refine((v) => v.next !== v.current, { path: ["next"], message: "Pakai kata sandi yang berbeda dari yang lama." });
