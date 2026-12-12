// Sparepart contoh untuk toko prototipe (SPEC 12.1). Harga, stok, dan kecocokan generasi hanya contoh.
// Foto dari Wikimedia Commons dengan lisensi bebas; kreditnya ada di src/modules/catalog/sample-photos.ts.

export const sampleProductCategories = [
  { slug: "oli-dan-cairan", name: "Oli dan cairan" },
  { slug: "filter", name: "Filter" },
  { slug: "rem", name: "Rem" },
  { slug: "kelistrikan", name: "Kelistrikan dan lampu" },
  { slug: "pendingin", name: "Pendingin mesin" },
  { slug: "bodi", name: "Bodi dan kaca" },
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
    name: "Oli mesin 0W-20, 1 liter",
    category: "oli-dan-cairan",
    compatibleGenerations: ["SIRION-15", "SIRION-18"],
    unit: "botol",
    price: 95_000,
    costAvg: 72_000,
    onHand: 40,
    minStock: 10,
    weightGram: 950,
    description: "Oli mesin sintetis kekentalan 0W-20 untuk mesin 1NR-VE. Ganti oli butuh sekitar 3,5 liter.",
  },
  {
    slug: "air-radiator-coolant-1l",
    sku: "CAI-COOL-1L",
    name: "Air radiator (coolant) siap pakai, 1 liter",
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
    name: "Filter oli",
    category: "filter",
    compatibleGenerations: ["SIRION-11", "SIRION-15", "SIRION-18"],
    unit: "pcs",
    price: 45_000,
    costAvg: 30_000,
    onHand: 30,
    minStock: 8,
    weightGram: 250,
    description: "Diganti setiap ganti oli mesin atau sesuai jadwal servis berkala.",
  },
  {
    slug: "filter-kabin-ac",
    sku: "FLT-AC-01",
    name: "Filter kabin AC",
    category: "filter",
    compatibleGenerations: ["SIRION-15", "SIRION-18"],
    unit: "pcs",
    price: 85_000,
    costAvg: 55_000,
    onHand: 12,
    minStock: 4,
    weightGram: 200,
    description: "Menyaring debu dari udara yang masuk ke kabin. Disarankan ganti setiap 20.000 km atau saat AC mulai berbau.",
  },
  {
    slug: "kampas-rem-depan",
    sku: "REM-KMP-DPN",
    name: "Kampas rem depan, 1 set",
    category: "rem",
    compatibleGenerations: ["SIRION-15", "SIRION-18"],
    unit: "set",
    price: 285_000,
    costAvg: 205_000,
    onHand: 8,
    minStock: 3,
    weightGram: 900,
    description: "Satu set untuk dua roda depan. Pemasangan di bengkel termasuk pengecekan piringan rem.",
  },
  {
    slug: "sepatu-rem-belakang",
    sku: "REM-SPT-BLK",
    name: "Sepatu rem belakang (tromol), 1 set",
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
    name: "Piringan rem depan",
    category: "rem",
    compatibleGenerations: ["SIRION-18"],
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
    name: "Busi iridium",
    category: "kelistrikan",
    compatibleGenerations: ["SIRION-11", "SIRION-15", "SIRION-18"],
    unit: "pcs",
    price: 95_000,
    costAvg: 65_000,
    onHand: 32,
    minStock: 8,
    weightGram: 60,
    description: "Dijual per buah. Mesin Sirion memakai 4 busi untuk 1NR-VE dan 3 busi untuk mesin 3 silinder.",
  },
  {
    slug: "aki-kering-12v-35ah",
    sku: "LST-AKI-35",
    name: "Aki kering 12V 35Ah",
    category: "kelistrikan",
    compatibleGenerations: ALL,
    unit: "pcs",
    price: 850_000,
    costAvg: 640_000,
    onHand: 5,
    minStock: 2,
    weightGram: 9500,
    description: "Aki bebas perawatan. Pemasangan di bengkel termasuk cek sistem pengisian.",
  },
  {
    slug: "bohlam-h4-60-55w",
    sku: "LST-H4-6055",
    name: "Bohlam lampu utama H4 60/55W",
    category: "kelistrikan",
    compatibleGenerations: ["SIRION-07", "SIRION-11"],
    unit: "pcs",
    price: 55_000,
    costAvg: 35_000,
    onHand: 20,
    minStock: 4,
    weightGram: 80,
    description: "Bohlam halogen standar untuk lampu utama.",
  },
  {
    slug: "radiator-assy",
    sku: "PDN-RAD-01",
    name: "Radiator assy",
    category: "pendingin",
    compatibleGenerations: ["SIRION-15"],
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
    name: "Karet wiper depan, 1 pasang",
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
