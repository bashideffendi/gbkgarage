import { z } from "zod";

// Template pesan WA (SPEC 8.2). Teks awal di sini; OWNER bisa mengubahnya lewat Setting "wa.templates".
// Saat disimpan, variabel yang tidak dikenal ditolak (lib/wa.ts validateTemplate).

export const WA_TEMPLATES = {
  booking_confirmed: {
    label: "Booking dikonfirmasi",
    vars: ["nama", "plat", "hari_tanggal", "jam", "link"],
    text: "Halo {nama}, booking servis {plat} di GBK Garage sudah dikonfirmasi untuk {hari_tanggal} pukul {jam} WIB. Detail dan lokasi: {link}. Kalau perlu ganti jadwal, balas pesan ini.",
  },
  booking_reminder: {
    label: "Pengingat H-1",
    vars: ["nama", "plat", "hari_tanggal", "jam", "link"],
    text: "Halo {nama}, mengingatkan jadwal servis {plat} besok, {hari_tanggal} pukul {jam} WIB. Detail: {link}. Kalau berhalangan, balas pesan ini supaya slotnya bisa diatur ulang.",
  },
  booking_rescheduled: {
    label: "Jadwal booking diubah",
    vars: ["nama", "plat", "hari_tanggal", "jam", "link"],
    text: "Halo {nama}, jadwal servis {plat} di GBK Garage sudah dipindah ke {hari_tanggal} pukul {jam} WIB. Detail: {link}. Kalau jamnya kurang pas, balas pesan ini.",
  },
  booking_cancelled: {
    label: "Booking dibatalkan bengkel",
    vars: ["nama", "plat", "hari_tanggal", "jam", "alasan", "link_booking"],
    text: "Halo {nama}, mohon maaf, booking servis {plat} untuk {hari_tanggal} pukul {jam} WIB dibatalkan: {alasan}. Pilih jadwal lain di {link_booking} atau balas pesan ini.",
  },
  vehicle_received: {
    label: "Mobil diterima",
    vars: ["nama", "plat", "link"],
    text: "Mobil {plat} sudah diterima. Progres servis, hasil pemeriksaan, dan estimasi biaya bisa dilihat di {link}.",
  },
  estimate_ready: {
    label: "Estimasi siap",
    vars: ["nama", "plat", "jumlah_item", "total", "link"],
    text: "Hasil pemeriksaan {plat} sudah ada: {jumlah_item} pekerjaan disarankan, estimasi {total}. Cek fotonya dan pilih pekerjaan yang disetujui di {link}. Pekerjaan tambahan baru dikerjakan setelah disetujui.",
  },
} as const satisfies Record<string, { label: string; vars: readonly string[]; text: string }>;

export type WaTemplateKey = keyof typeof WA_TEMPLATES;
export const WA_TEMPLATE_KEYS = Object.keys(WA_TEMPLATES) as WaTemplateKey[];

/** Isi Setting "wa.templates": hanya template yang sudah diubah OWNER. */
export const waTemplateOverridesSchema = z.record(z.string(), z.string().min(1).max(1000));

export function resolveTemplate(key: WaTemplateKey, overrides: Record<string, string> | null): string {
  return overrides?.[key] ?? WA_TEMPLATES[key].text;
}
