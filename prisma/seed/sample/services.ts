import type { ServiceKind } from "@/generated/prisma/client";

// Katalog jasa contoh (SPEC 12.1, T2). Harga dan durasi hanya contoh, diganti pemilik bengkel lewat katalog.

type SampleService = {
  slug: string;
  name: string;
  category: string;
  kind: ServiceKind;
  price: number;
  priceIsFrom: boolean;
  durationMin: number;
  description: string;
};

export const sampleServices: SampleService[] = [
  {
    slug: "ganti-oli-filter",
    name: "Ganti oli mesin + filter oli",
    category: "Perawatan berkala",
    kind: "PACKAGE",
    price: 250_000,
    priceIsFrom: true,
    durationMin: 30,
    description: "Oli mesin, filter oli, dan pengecekan level cairan. Harga tergantung merek oli.",
  },
  {
    slug: "servis-berkala",
    name: "Servis berkala",
    category: "Perawatan berkala",
    kind: "PACKAGE",
    price: 450_000,
    priceIsFrom: true,
    durationMin: 120,
    description: "Ganti oli dan filter oli, bersihkan filter udara, cek rem, aki, lampu, dan kaki-kaki.",
  },
  {
    slug: "tune-up",
    name: "Tune up",
    category: "Mesin",
    kind: "SERVICE",
    price: 300_000,
    priceIsFrom: false,
    durationMin: 120,
    description: "Bersihkan throttle body dan injektor, cek busi dan koil, setel ulang idle.",
  },
  {
    slug: "scan-ecu",
    name: "Scan ECU",
    category: "Mesin",
    kind: "SERVICE",
    price: 100_000,
    priceIsFrom: false,
    durationMin: 30,
    description: "Baca kode kerusakan dan data sensor untuk mencari penyebab lampu check engine.",
  },
  {
    slug: "ganti-kopling",
    name: "Ganti kopling",
    category: "Mesin",
    kind: "SERVICE",
    price: 450_000,
    priceIsFrom: true,
    durationMin: 240,
    description: "Ongkos bongkar pasang kopling Sirion manual. Part dihitung terpisah.",
  },
  {
    slug: "kuras-oli-matic",
    name: "Kuras oli transmisi matic",
    category: "Mesin",
    kind: "SERVICE",
    price: 350_000,
    priceIsFrom: true,
    durationMin: 60,
    description: "Ganti oli transmisi otomatis untuk Sirion AT.",
  },
  {
    slug: "servis-rem",
    name: "Servis rem",
    category: "Rem dan kaki-kaki",
    kind: "SERVICE",
    price: 150_000,
    priceIsFrom: false,
    durationMin: 60,
    description: "Bersihkan dan setel rem depan dan belakang. Kampas rem dihitung terpisah.",
  },
  {
    slug: "kuras-minyak-rem",
    name: "Kuras minyak rem",
    category: "Rem dan kaki-kaki",
    kind: "SERVICE",
    price: 120_000,
    priceIsFrom: false,
    durationMin: 45,
    description: "Ganti minyak rem dan buang angin palsu di keempat roda.",
  },
  {
    slug: "cek-kaki-kaki",
    name: "Pemeriksaan kaki-kaki",
    category: "Rem dan kaki-kaki",
    kind: "SERVICE",
    price: 100_000,
    priceIsFrom: true,
    durationMin: 60,
    description: "Cari sumber bunyi dan oblak di shock, tie rod, ball joint, dan bearing roda.",
  },
  {
    slug: "servis-ac",
    name: "Servis AC",
    category: "AC dan kelistrikan",
    kind: "SERVICE",
    price: 350_000,
    priceIsFrom: true,
    durationMin: 120,
    description: "Cek tekanan dan kebocoran, isi freon, bersihkan filter kabin.",
  },
  {
    slug: "cek-kelistrikan",
    name: "Pemeriksaan kelistrikan",
    category: "AC dan kelistrikan",
    kind: "SERVICE",
    price: 100_000,
    priceIsFrom: true,
    durationMin: 60,
    description: "Lampu, klakson, power window, dan sistem pengisian aki.",
  },
  {
    slug: "ganti-aki",
    name: "Pasang aki baru",
    category: "AC dan kelistrikan",
    kind: "SERVICE",
    price: 50_000,
    priceIsFrom: false,
    durationMin: 20,
    description: "Ongkos pasang dan cek pengisian. Aki dihitung terpisah.",
  },
];
