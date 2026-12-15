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
    transmission: "Manual atau matic",
    looks: "Bentuk membulat; versi 2009 beda sedikit di grille, bumper, dan lampu",
  },
  "SIRION-11": {
    engine: "K3-VE",
    transmission: "Manual atau matic",
    looks: "Sejak 2015 grille-nya honeycomb besar menyatu dengan bumper",
  },
  "SIRION-18": {
    engine: "1NR-VE",
    transmission: "Manual atau matic",
    looks: "Bodi lebih besar, lampu depan dan belakang LED, pelek 15 inci",
  },
  "SIRION-22": {
    engine: "1NR-VE",
    transmission: "Matic CVT",
    looks: "Lampu depan full LED dan bumper baru; varian R pakai body kit",
  },
};

export type CommonIssue = { title: string; applies: string; body: string; link?: { href: string; label: string } };

export const RECALL_URL = "https://daihatsu.co.id/recall";

export const COMMON_ISSUES: CommonIssue[] = [
  {
    title: "Bunyi Gluduk di Kaki Depan",
    applies: "Sirion 2007–2017",
    body: "Biasanya karet support shock depan yang sudah aus. Tie rod dan bearing roda kami cek juga, supaya yang diganti memang yang rusak.",
  },
  {
    title: "Recall Pompa Bensin",
    applies: "Sirion produksi Jan 2018–Sep 2019",
    body: "Pompa bensinnya bisa bikin mesin tersendat atau mati. Penggantiannya gratis di bengkel resmi Daihatsu, jadi cek nomor rangka dulu.",
    link: { href: RECALL_URL, label: "Cek Nomor Rangka" },
  },
  {
    title: "Matic Menghentak dari P ke D",
    applies: "Sirion matic",
    body: "Sering karena oli transmisi sudah lama tidak diganti. Level dan warnanya kami cek dulu sebelum menyarankan kuras.",
  },
  {
    title: "Oli CVT Bukan ATF",
    applies: "Sirion 2022 ke atas",
    body: "Transmisi CVT wajib pakai oli CVT. Jadwal gantinya tiap 80.000 km atau 4 tahun.",
  },
];

export type FaqItem = { question: string; answer: string };

export const SIRION_FAQ: FaqItem[] = [
  {
    question: "Servis berkala Sirion tiap berapa lama?",
    answer: "Tiap 10.000 km atau 6 bulan, mana yang duluan. Ini anjuran Daihatsu.",
  },
  {
    question: "Ganti oli Sirion butuh berapa liter?",
    answer:
      "Mesin K3-VE (2007–2017) sekitar 3,1 liter kalau filter oli ikut diganti. Untuk mesin 1NR-VE (2018 ke atas), kami ikuti buku manual mobilnya lalu cek ulang pakai dipstik.",
  },
  {
    question: "Sirion matic boleh pakai ATF biasa?",
    answer: "Matic 2007–2022 memang pakai ATF. Sirion 2022 ke atas sudah CVT, jadi wajib oli CVT, bukan ATF.",
  },
  {
    question: "Bagaimana cara cek recall pompa bensin?",
    answer:
      "Masukkan nomor rangka di daihatsu.co.id/recall atau telepon Daihatsu Access 1-500-898. Recall ini untuk Sirion produksi Januari 2018–September 2019 dan penggantiannya gratis di bengkel resmi Daihatsu.",
  },
  {
    question: "Filter oli Xenia atau Avanza bisa dipakai di Sirion?",
    answer: "Bisa. Kodenya sama, 15601-BZ010.",
  },
  {
    question: "Berapa ukuran ban Sirion?",
    answer: "Sirion 2011–2017 pakai 175/65 R14. Sirion 2018 ke atas pakai 185/55 R15.",
  },
  {
    question: "Kenapa part Sirion kadang harus inden?",
    answer:
      "Sirion diimpor utuh dari Malaysia, jadi part khususnya, seperti support shock dan part bodi, kadang harus dipesan dulu. Tanyakan stoknya lewat WhatsApp sebelum datang.",
  },
];
