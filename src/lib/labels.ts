// Label tampilan untuk setiap enum (SPEC 1.5). Komponen tidak menulis ulang label sendiri.
import type { Role } from "./rbac";

export const ROLE_LABEL: Record<Role, string> = {
  OWNER: "Pemilik",
  ADMIN: "Admin",
  MEKANIK: "Mekanik",
};

export const CUSTOMER_SOURCE_LABEL = {
  WEBSITE: "Website",
  WALK_IN: "Datang langsung",
  REFERRAL: "Rekomendasi",
  COMMUNITY: "Komunitas",
  OTHER: "Lainnya",
} as const;

export const TRANSMISSION_LABEL = {
  MT: "Manual",
  AT: "Otomatis",
} as const;

/** Kelompok data contoh (SPEC 12.1) dan namanya di banner mode prototipe. */
export const SAMPLE_FLAG_LABEL = {
  schedule: "jam buka & slot",
  catalog: "jasa & harga",
  brand: "logo & warna",
  bank: "rekening & QRIS",
  waNumber: "nomor WhatsApp bengkel",
  content: "isi website",
} as const;

export type SampleFlag = keyof typeof SAMPLE_FLAG_LABEL;
export const SAMPLE_FLAGS = Object.keys(SAMPLE_FLAG_LABEL) as SampleFlag[];
