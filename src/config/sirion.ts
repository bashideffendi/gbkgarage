// Isi beranda tentang Sirion (D120). Faktanya dari riset bersumber (docs/riset-sirion.md); gayanya bengkel
// rumahan yang paham Sirion, bukan brosur dealer. Klaim yang sumbernya belum seragam (SAE oli, kapasitas oli
// 1NR-VE, coolant, DOT minyak rem) sengaja tidak ditulis.

/** Wilayah Solo Raya (Subosukawonosraten), dipakai di JSON-LD `areaServed`. */
export const SOLO_RAYA = ["Solo", "Sukoharjo", "Karanganyar", "Boyolali", "Klaten", "Sragen", "Wonogiri"] as const;

export type Generation = { code: string; label: string; fromYear: number; toYear: number | null };

/**
 * Kelompok generasi Sirion di Indonesia (D120), dari riset: generasi 1 dijual April 2007, generasi 2 diluncurkan
 * 23 Juli 2011 dan dijual sampai akhir 2017 (facelift Februari 2015 hanya ubahan tampilan), generasi 3 diluncurkan
 * 13 Februari 2018, dan facelift D-CVT 2 Juni 2022. Dikunci di kode, bukan di Pengaturan, supaya rentangnya tidak
 * bisa salah ketik. Kodenya tersimpan di Vehicle.generation dan Product.compatibleGenerations, jadi jangan diganti.
 */
export const SIRION_GENERATIONS: Generation[] = [
  { code: "SIRION-07", label: "Sirion 2007–2011", fromYear: 2007, toYear: 2011 },
  { code: "SIRION-11", label: "Sirion 2011–2017", fromYear: 2011, toYear: 2017 },
  { code: "SIRION-18", label: "Sirion 2018–2022", fromYear: 2018, toYear: 2022 },
  { code: "SIRION-22", label: "Sirion 2022–Sekarang", fromYear: 2022, toYear: null },
];

/** Nama generasi dari kodenya; kode lama yang tidak dikenal dikembalikan apa adanya. */
export function generationLabel(code: string | null | undefined): string | null {
  if (!code) return null;
  return SIRION_GENERATIONS.find((g) => g.code === code)?.label ?? code;
}

export type GenerationFacts = { engine: string; transmission: string; looks: string };

/** Ciri tiap kelompok generasi, dicocokkan dengan kode di SIRION_GENERATIONS. */
export const GENERATION_FACTS: Record<string, GenerationFacts> = {
  "SIRION-07": {
    engine: "K3-VE",
    transmission: "Manual atau otomatis",
    looks: "Desain membulat. Model 2009 mendapat penyegaran pada grille, bumper, dan lampu.",
  },
  "SIRION-11": {
    engine: "K3-VE",
    transmission: "Manual atau otomatis",
    looks: "Model facelift 2015 memakai grille honeycomb besar yang menyatu dengan bumper.",
  },
  "SIRION-18": {
    engine: "1NR-VE",
    transmission: "Manual atau otomatis",
    looks: "Bodi lebih besar, lampu depan dan belakang LED, serta pelek 15 inci.",
  },
  "SIRION-22": {
    engine: "1NR-VE",
    transmission: "Otomatis D-CVT",
    looks: "Lampu depan full LED dan bumper baru. Varian R dilengkapi body kit.",
  },
};

export type CommonIssue = { title: string; applies: string; body: string; link?: { href: string; label: string } };

/** Halaman Special Service Campaign Daihatsu: cek status recall dengan nomor rangka (STNK/BPKB). */
export const RECALL_URL = "https://daihatsu.co.id/ssc";

export const COMMON_ISSUES: CommonIssue[] = [
  {
    title: "Bunyi pada Kaki-Kaki Depan",
    applies: "Sirion 2007–2017",
    body: "Penyebab yang paling sering adalah karet support shock depan yang sudah aus. Tie rod dan bearing roda juga kami periksa agar hanya komponen yang rusak yang diganti.",
  },
  {
    title: "Recall Pompa Bensin",
    applies: "Sirion produksi Januari 2018–September 2019",
    body: "Pompa bensin pada unit ini dapat membuat mesin tersendat atau mati. Penggantiannya gratis di bengkel resmi Daihatsu. Status kendaraan dapat diperiksa dengan nomor rangka.",
    link: { href: RECALL_URL, label: "Cek Nomor Rangka" },
  },
  {
    title: "Transmisi Otomatis Menghentak dari P ke D",
    applies: "Sirion transmisi otomatis",
    body: "Umumnya disebabkan oli transmisi yang sudah lama tidak diganti. Kami memeriksa level dan kondisi oli terlebih dahulu sebelum menyarankan penggantian.",
  },
  {
    title: "Oli CVT Tidak Boleh Diganti ATF",
    applies: "Sirion 2022–Sekarang",
    body: "Transmisi D-CVT wajib memakai oli CVT. Daihatsu menganjurkan penggantiannya setiap 80.000 km atau 4 tahun.",
  },
];

export type FaqItem = { question: string; answer: string };

export const SIRION_FAQ: FaqItem[] = [
  {
    question: "Berapa interval servis berkala Sirion?",
    answer: "Setiap 10.000 km atau 6 bulan, mana yang tercapai lebih dulu, sesuai anjuran Daihatsu.",
  },
  {
    question: "Berapa liter oli mesin yang dibutuhkan Sirion?",
    answer:
      "Mesin K3-VE (Sirion 2007–2017) membutuhkan sekitar 3,1 liter bila filter oli ikut diganti. Untuk mesin 1NR-VE (Sirion 2018 ke atas), kami mengikuti buku manual kendaraan, lalu memeriksa ulang level oli dengan dipstik.",
  },
  {
    question: "Apakah Sirion otomatis boleh memakai ATF?",
    answer:
      "Sirion otomatis hingga pertengahan 2022 memakai transmisi 4 percepatan dengan ATF. Sejak Juni 2022, Sirion memakai transmisi D-CVT yang wajib diisi oli CVT, bukan ATF.",
  },
  {
    question: "Bagaimana cara memeriksa recall pompa bensin?",
    answer:
      "Masukkan nomor rangka di daihatsu.co.id/ssc atau hubungi Daihatsu Access di 1-500-898. Recall ini berlaku untuk Sirion produksi Januari 2018–September 2019, dan penggantiannya gratis di bengkel resmi Daihatsu.",
  },
  {
    question: "Apakah filter oli Xenia atau Avanza cocok untuk Sirion?",
    answer: "Cocok. Kode partnya sama, yaitu 15601-BZ010.",
  },
  {
    question: "Berapa ukuran ban standar Sirion?",
    answer: "Sirion 2011–2017 memakai ban 175/65 R14, sedangkan Sirion 2018 ke atas memakai 185/55 R15.",
  },
  {
    question: "Mengapa beberapa part Sirion perlu dipesan terlebih dahulu?",
    answer:
      "Sirion diimpor utuh dari Malaysia, sehingga part tertentu, seperti support shock dan part bodi, sering kali perlu dipesan terlebih dahulu. Silakan tanyakan ketersediaan stok melalui WhatsApp sebelum datang.",
  },
];
