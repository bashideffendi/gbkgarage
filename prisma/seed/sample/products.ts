// Sparepart contoh untuk toko prototipe (SPEC 12.1). Harga dan stok hanya contoh; nama, kode part, dan kecocokan
// generasi mengikuti riset (D120, docs/riset-sirion.md). Klaim tanpa sumber tidak ditulis.
// Foto dari Wikimedia Commons dengan lisensi bebas; kreditnya ada di src/modules/catalog/sample-photos.ts.

export const sampleProductCategories = [
  { slug: "oli-dan-cairan", name: "Oli dan Cairan" },
  { slug: "filter", name: "Filter" },
  { slug: "rem", name: "Rem" },
  { slug: "kelistrikan", name: "Kelistrikan dan Lampu" },
  { slug: "pendingin", name: "Pendingin Mesin" },
  { slug: "bodi", name: "Bodi dan Kaca" },
] as const;

type CategorySlug = (typeof sampleProductCategories)[number]["slug"];

type SampleProduct = {
  slug: string;
  sku: string;
  name: string;
  category: CategorySlug;
  /** Kode generasi; kosong = cocok untuk semua generasi. */
  compatibleGenerations: string[];
  unit: string;
  price: number;
  costAvg: number;
  onHand: number;
  minStock: number;
  weightGram: number;
  description: string;
};

const ALL: string[] = [];

export const sampleProducts: SampleProduct[] = [
  {
    slug: "oli-mesin-0w20-1l",
    sku: "OLI-0W20-1L",
    name: "Oli Mesin 0W-20 Full Sintetis, 1 Liter",
    category: "oli-dan-cairan",
    compatibleGenerations: ["SIRION-18", "SIRION-22"],
    unit: "botol",
    price: 95_000,
    costAvg: 72_000,
    onHand: 40,
    minStock: 10,
    weightGram: 950,
    description: "Untuk mesin 1NR-VE (Sirion 2018 ke atas). Cocokkan kekentalannya dengan buku manual mobilmu sebelum membeli.",
  },
  {
    slug: "air-radiator-coolant-1l",
    sku: "CAI-COOL-1L",
    name: "Air Radiator (Coolant) Siap Pakai, 1 Liter",
    category: "oli-dan-cairan",
    compatibleGenerations: ALL,
    unit: "botol",
    price: 45_000,
    costAvg: 31_000,
    onHand: 24,
    minStock: 6,
    weightGram: 1100,
    description: "Coolant siap pakai, tidak perlu dicampur air. Dipakai untuk menambah atau mengganti cairan radiator.",
  },
  {
    slug: "filter-oli",
    sku: "FLT-OLI-01",
    name: "Filter Oli 15601-BZ010",
    category: "filter",
    compatibleGenerations: ALL,
    unit: "pcs",
    price: 45_000,
    costAvg: 30_000,
    onHand: 30,
    minStock: 8,
    weightGram: 250,
    description: "Kode part Daihatsu 15601-BZ010 untuk Sirion semua generasi. Sama dengan filter oli Xenia, Avanza, Terios, Ayla, dan Sigra. Diganti setiap ganti oli mesin.",
  },
  {
    slug: "filter-kabin-ac",
    sku: "FLT-AC-01",
    name: "Filter Kabin AC",
    category: "filter",
    compatibleGenerations: ["SIRION-18", "SIRION-22"],
    unit: "pcs",
    price: 85_000,
    costAvg: 55_000,
    onHand: 12,
    minStock: 4,
    weightGram: 200,
    description: "Untuk Sirion 2018 ke atas. Menyaring debu dari udara yang masuk ke kabin; dicek setiap servis berkala dan diganti lebih cepat kalau AC mulai berbau.",
  },
  {
    slug: "kampas-rem-depan",
    sku: "REM-KMP-DPN",
    name: "Kampas Rem Depan, 1 Set",
    category: "rem",
    compatibleGenerations: ["SIRION-18", "SIRION-22"],
    unit: "set",
    price: 285_000,
    costAvg: 205_000,
    onHand: 8,
    minStock: 3,
    weightGram: 900,
    description: "Satu set untuk dua roda depan Sirion 2018 ke atas (kode Daihatsu D04465-BZ153). Sirion 2007–2017 memakai kampas berbeda. Pemasangan di bengkel termasuk pengecekan piringan rem.",
  },
  {
    slug: "sepatu-rem-belakang",
    sku: "REM-SPT-BLK",
    name: "Sepatu Rem Belakang (Tromol), 1 Set",
    category: "rem",
    compatibleGenerations: ALL,
    unit: "set",
    price: 240_000,
    costAvg: 170_000,
    onHand: 6,
    minStock: 2,
    weightGram: 1200,
    description: "Satu set untuk dua roda belakang dengan rem tromol.",
  },
  {
    slug: "piringan-rem-depan",
    sku: "REM-PRG-DPN",
    name: "Piringan Rem Depan",
    category: "rem",
    compatibleGenerations: ["SIRION-18", "SIRION-22"],
    unit: "pcs",
    price: 450_000,
    costAvg: 330_000,
    onHand: 2,
    minStock: 2,
    weightGram: 4200,
    description: "Dijual per keping. Biasanya diganti sepasang kalau ketebalannya sudah di bawah batas.",
  },
  {
    slug: "busi-iridium",
    sku: "LST-BUSI-IR",
    name: "Busi Iridium Denso SC16HR11",
    category: "kelistrikan",
    compatibleGenerations: ["SIRION-18", "SIRION-22"],
    unit: "pcs",
    price: 95_000,
    costAvg: 65_000,
    onHand: 32,
    minStock: 8,
    weightGram: 60,
    description: "Busi standar mesin 1NR-VE (kode 90919-01275), sama dengan Avanza dan Xenia bermesin 1NR-VE. Satu mesin butuh 4 busi; dijual per buah.",
  },
  {
    slug: "aki-kering-12v-35ah",
    sku: "LST-AKI-35",
    name: "Aki NS40ZL 12V 35Ah",
    category: "kelistrikan",
    compatibleGenerations: ALL,
    unit: "pcs",
    price: 850_000,
    costAvg: 640_000,
    onHand: 5,
    minStock: 2,
    weightGram: 9500,
    description: "Ukuran aki standar Sirion semua generasi (NS40ZL, setara 36B20L). Pemasangan di bengkel termasuk cek sistem pengisian.",
  },
  {
    slug: "bohlam-h4-60-55w",
    sku: "LST-H4-6055",
    name: "Bohlam Lampu Utama H4 60/55W",
    category: "kelistrikan",
    compatibleGenerations: ["SIRION-07", "SIRION-11"],
    unit: "pcs",
    price: 55_000,
    costAvg: 35_000,
    onHand: 20,
    minStock: 4,
    weightGram: 80,
    description: "Bohlam halogen lampu utama untuk Sirion sebelum 2018; Sirion 2018 ke atas sudah memakai lampu LED. Cocokkan soket dengan bohlam lama sebelum membeli.",
  },
  {
    slug: "radiator-assy",
    sku: "PDN-RAD-01",
    name: "Radiator Assy",
    category: "pendingin",
    compatibleGenerations: ["SIRION-11"],
    unit: "pcs",
    price: 1_250_000,
    costAvg: 930_000,
    onHand: 0,
    minStock: 1,
    weightGram: 3500,
    description: "Radiator lengkap. Pemasangan di bengkel termasuk pengisian ulang coolant.",
  },
  {
    slug: "karet-wiper-depan",
    sku: "BDI-WPR-DPN",
    name: "Karet Wiper Depan, 1 Pasang",
    category: "bodi",
    compatibleGenerations: ALL,
    unit: "pasang",
    price: 65_000,
    costAvg: 40_000,
    onHand: 15,
    minStock: 4,
    weightGram: 150,
    description: "Sepasang karet pengganti untuk wiper kaca depan.",
  },
];
