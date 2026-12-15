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
    name: "Ganti Oli Mesin + Filter Oli",
    category: "Perawatan Berkala",
    kind: "PACKAGE",
    price: 250_000,
    priceIsFrom: true,
    durationMin: 30,
    description: "Oli mesin, filter oli, dan pengecekan level cairan. Mesin K3-VE (Sirion 2007–2017) butuh sekitar 3,1 liter oli bila filter ikut diganti. Harga tergantung merek oli.",
  },
  {
    slug: "servis-berkala",
    name: "Servis Berkala",
    category: "Perawatan Berkala",
    kind: "PACKAGE",
    price: 450_000,
    priceIsFrom: true,
    durationMin: 120,
    description: "Anjuran Daihatsu: setiap 10.000 km atau 6 bulan, mana yang lebih dulu. Ganti oli dan filter oli, bersihkan filter udara, cek rem, aki, lampu, dan kaki-kaki.",
  },
  {
    slug: "tune-up",
    name: "Tune Up",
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
    name: "Ganti Kopling",
    category: "Mesin",
    kind: "SERVICE",
    price: 450_000,
    priceIsFrom: true,
    durationMin: 240,
    description: "Ongkos bongkar pasang kopling Sirion manual. Part dihitung terpisah.",
  },
  {
    slug: "kuras-oli-matic",
    name: "Kuras Oli Transmisi Otomatis dan CVT",
    category: "Mesin",
    kind: "SERVICE",
    price: 350_000,
    priceIsFrom: true,
    durationMin: 60,
    description: "Untuk Sirion otomatis 4 percepatan (2007–2022) dan D-CVT (2022 ke atas). D-CVT wajib memakai oli CVT, bukan ATF; Daihatsu menjadwalkan penggantiannya tiap 80.000 km atau 4 tahun.",
  },
  {
    slug: "servis-rem",
    name: "Servis Rem",
    category: "Rem dan Kaki-Kaki",
    kind: "SERVICE",
    price: 150_000,
    priceIsFrom: false,
    durationMin: 60,
    description: "Bersihkan dan setel rem depan dan belakang. Kampas rem dihitung terpisah.",
  },
  {
    slug: "kuras-minyak-rem",
    name: "Kuras Minyak Rem",
    category: "Rem dan Kaki-Kaki",
    kind: "SERVICE",
    price: 120_000,
    priceIsFrom: false,
    durationMin: 45,
    description: "Ganti minyak rem dan buang angin palsu di keempat roda.",
  },
  {
    slug: "cek-kaki-kaki",
    name: "Pemeriksaan Kaki-Kaki",
    category: "Rem dan Kaki-Kaki",
    kind: "SERVICE",
    price: 100_000,
    priceIsFrom: true,
    durationMin: 60,
    description: "Pemeriksaan sumber bunyi dan oblak pada shock, tie rod, ball joint, dan bearing roda. Pada Sirion 2007–2017, bunyi di kaki-kaki depan paling sering berasal dari karet support shockbreaker yang aus.",
  },
  {
    slug: "ganti-support-shock",
    name: "Ganti Karet Support Shock Depan",
    category: "Rem dan Kaki-Kaki",
    kind: "SERVICE",
    price: 250_000,
    priceIsFrom: true,
    durationMin: 90,
    description: "Penanganan bunyi di kaki-kaki depan Sirion 2007–2017 saat melewati polisi tidur atau jalan rusak, yang paling sering disebabkan karet support shock yang aus. Harga bergantung pada merek part.",
  },
  {
    slug: "servis-ac",
    name: "Servis AC",
    category: "AC dan Kelistrikan",
    kind: "SERVICE",
    price: 350_000,
    priceIsFrom: true,
    durationMin: 120,
    description: "Cek tekanan dan kebocoran, isi freon, bersihkan filter kabin.",
  },
  {
    slug: "cek-kelistrikan",
    name: "Pemeriksaan Kelistrikan",
    category: "AC dan Kelistrikan",
    kind: "SERVICE",
    price: 100_000,
    priceIsFrom: true,
    durationMin: 60,
    description: "Lampu, klakson, power window, dan sistem pengisian aki.",
  },
  {
    slug: "ganti-aki",
    name: "Pasang Aki Baru",
    category: "AC dan Kelistrikan",
    kind: "SERVICE",
    price: 50_000,
    priceIsFrom: false,
    durationMin: 20,
    description: "Ongkos pasang dan cek pengisian. Aki dihitung terpisah.",
  },
];
