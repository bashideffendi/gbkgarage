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
  ready_for_pickup: {
    label: "Mobil siap diambil",
    vars: ["nama", "plat", "total", "link", "jam_tutup"],
    text: "Servis {plat} sudah selesai dan mobil bisa diambil. Tagihan {total}. Rincian nota dan cara bayar: {link}. Hari ini buka sampai {jam_tutup}.",
  },
  payment_received: {
    label: "Pembayaran diterima",
    vars: ["nama", "nomor_nota", "jumlah", "link"],
    text: "Pembayaran {nomor_nota} sebesar {jumlah} sudah diterima. Terima kasih. Nota: {link}",
  },
  payment_rejected: {
    label: "Bukti bayar ditolak",
    vars: ["nama", "nomor", "alasan", "link"],
    text: "Bukti bayar untuk {nomor} belum bisa diterima: {alasan}. Silakan unggah ulang di {link} atau balas pesan ini.",
  },
  order_payment_ready: {
    label: "Ongkir & total pesanan",
    vars: ["nama", "nomor_pesanan", "total", "batas_bayar", "link"],
    text: "Halo {nama}, total pesanan {nomor_pesanan} termasuk ongkir {total}. Cara bayar dan unggah bukti di {link} sebelum {batas_bayar}.",
  },
  order_shipped: {
    label: "Pesanan dikirim",
    vars: ["nama", "nomor_pesanan", "kurir", "resi", "link"],
    text: "Pesanan {nomor_pesanan} sudah dikirim lewat {kurir}, nomor resi {resi}. Status pesanan: {link}",
  },
  order_ready_pickup: {
    label: "Pesanan siap diambil",
    vars: ["nama", "nomor_pesanan", "jam_buka", "link"],
    text: "Pesanan {nomor_pesanan} sudah siap diambil di GBK Garage. Jam buka: {jam_buka}. Detail: {link}",
  },
  follow_up: {
    label: "Tindak lanjut H+3",
    vars: ["nama", "plat", "tanggal", "link"],
    text: "Halo {nama}, bagaimana kondisi {plat} setelah servis tanggal {tanggal}? Kalau ada yang terasa kurang pas, balas pesan ini. Ulasan singkat juga bisa diisi di {link}.",
  },
  service_due: {
    label: "Pengingat servis berkala",
    vars: ["nama", "plat", "tanggal_terakhir", "odometer_terakhir", "perkiraan", "link_booking"],
    text: "Halo {nama}, servis terakhir {plat} tanggal {tanggal_terakhir} di {odometer_terakhir} km. Servis berikutnya diperkirakan sekitar {perkiraan}. Pilih jadwal di {link_booking} atau balas pesan ini.",
  },
  declined_work: {
    label: "Pekerjaan tertunda",
    vars: ["nama", "plat", "tanggal", "daftar_pekerjaan", "link_booking"],
    text: "Halo {nama}, saat servis {tanggal} ada pekerjaan yang ditunda untuk {plat}: {daftar_pekerjaan}. Kalau ingin dijadwalkan, pilih waktu di {link_booking}.",
  },
  customer_card: {
    label: "Kartu pelanggan",
    vars: ["nama", "plat", "link"],
    text: "Ini kartu pelanggan GBK Garage untuk {plat}. Riwayat servis dan poin bisa dilihat di {link}. Link ini khusus untuk kamu, jangan dibagikan.",
  },
  campaign_general: {
    label: "Kampanye umum",
    vars: ["nama", "plat", "link_booking"],
    text: "Halo {nama}, GBK Garage masih punya slot servis kosong minggu ini untuk {plat}. Pilih jadwal di {link_booking} atau balas pesan ini.",
  },
} as const satisfies Record<string, { label: string; vars: readonly string[]; text: string }>;

export type WaTemplateKey = keyof typeof WA_TEMPLATES;
export const WA_TEMPLATE_KEYS = Object.keys(WA_TEMPLATES) as WaTemplateKey[];

/** Isi Setting "wa.templates": hanya template yang sudah diubah OWNER. */
export const waTemplateOverridesSchema = z.record(z.string(), z.string().min(1).max(1000));

export function resolveTemplate(key: WaTemplateKey, overrides: Record<string, string> | null): string {
  return overrides?.[key] ?? WA_TEMPLATES[key].text;
}
