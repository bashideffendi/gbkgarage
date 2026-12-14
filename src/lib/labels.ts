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

export const ORDER_STATUS_LABEL = {
  AWAITING_PAYMENT: "Menunggu pembayaran",
  PAYMENT_REVIEW: "Bukti bayar diperiksa",
  PROCESSING: "Dikemas",
  SHIPPED: "Dikirim",
  READY_FOR_PICKUP: "Siap diambil",
  COMPLETED: "Selesai",
  EXPIRED: "Kedaluwarsa",
  CANCELLED: "Dibatalkan",
} as const;

export type OrderStatusKey = keyof typeof ORDER_STATUS_LABEL;

/** Warna chip status pesanan (selalu bersama ikon + label). */
export const ORDER_STATUS_TONE: Record<OrderStatusKey, "ok" | "attention" | "urgent" | "info" | "neutral"> = {
  AWAITING_PAYMENT: "attention",
  PAYMENT_REVIEW: "info",
  PROCESSING: "info",
  SHIPPED: "info",
  READY_FOR_PICKUP: "ok",
  COMPLETED: "ok",
  EXPIRED: "neutral",
  CANCELLED: "neutral",
};

export const FULFILLMENT_LABEL = {
  SHIP: "Kirim ke alamat",
  PICKUP: "Ambil di bengkel",
} as const;

export const STOCK_STATUS_LABEL = {
  IN_STOCK: "Tersedia",
  LOW: "Stok terbatas",
  OUT: "Habis",
} as const;

export const BOOKING_STATUS_LABEL = {
  PENDING: "Menunggu konfirmasi",
  CONFIRMED: "Terkonfirmasi",
  CHECKED_IN: "Sudah datang",
  CANCELLED: "Dibatalkan",
  NO_SHOW: "Tidak datang",
} as const;

export type BookingStatusKey = keyof typeof BOOKING_STATUS_LABEL;

export const BOOKING_STATUS_TONE: Record<BookingStatusKey, "ok" | "attention" | "urgent" | "info" | "neutral"> = {
  PENDING: "attention",
  CONFIRMED: "info",
  CHECKED_IN: "ok",
  CANCELLED: "neutral",
  NO_SHOW: "urgent",
};

export const BOOKING_SOURCE_LABEL = {
  WEBSITE: "Website",
  ADMIN: "Dibuat tim",
} as const;
