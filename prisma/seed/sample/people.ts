// Generator pelanggan & kendaraan contoh. Seeded, jadi hasilnya selalu sama.
// Nomor HP hanya pola dummy 0812-0000-xxxx (SPEC 12).

import { SIRION_GENERATIONS as generations } from "@/config/sirion";

export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const FIRST = [
  "Agus", "Budi", "Slamet", "Wahyu", "Joko", "Bambang", "Sri", "Dwi", "Eko", "Rina",
  "Dewi", "Ratna", "Fajar", "Hendra", "Yudi", "Teguh", "Bayu", "Aditya", "Rizky", "Nur",
  "Siti", "Lestari", "Wulan", "Arif", "Danang", "Sigit", "Hadi", "Puji", "Andi", "Yoga",
  "Galih", "Tri", "Anisa", "Fitri", "Indah", "Putri", "Rahmat", "Bagus", "Dimas", "Fikri",
];
const LAST = [
  "Santoso", "Wibowo", "Saputra", "Prasetyo", "Nugroho", "Hidayat", "Kurniawan", "Setiawan",
  "Pratama", "Wijaya", "Susanto", "Purnomo", "Utomo", "Rahayu", "Handayani", "Permana",
  "Firmansyah", "Hartono", "Sari", "Maulana",
];
const AREAS: Array<[string, number]> = [["AD", 0.7], ["H", 0.1], ["AB", 0.1], ["B", 0.1]];
const COLORS = ["Putih", "Hitam", "Silver", "Merah", "Biru", "Abu-abu"];
const SOURCES = ["WEBSITE", "WALK_IN", "REFERRAL", "COMMUNITY", "OTHER"] as const;
const LETTERS = "ABCDEFGHJKLMNPRSTUVWXYZ";

export type SampleCustomer = {
  id: string;
  name: string;
  phone: string;
  source: (typeof SOURCES)[number];
  tags: string[];
  vehicles: Array<{
    id: string;
    plate: string;
    generation: string;
    year: number;
    transmission: "MT" | "AT";
    color: string;
    lastOdometer: number;
  }>;
};

export function buildSampleCustomers(count = 300, seed = 20261213): SampleCustomer[] {
  const rand = mulberry32(seed);
  const pick = <T,>(list: readonly T[]) => list[Math.floor(rand() * list.length)] as T;
  const usedPlates = new Set<string>();

  const area = () => {
    let r = rand();
    for (const [code, weight] of AREAS) {
      if ((r -= weight) <= 0) return code;
    }
    return "AD";
  };

  const plate = () => {
    for (;;) {
      const num = 1 + Math.floor(rand() * 9998);
      const suffixLen = 2 + Math.floor(rand() * 2);
      const suffix = Array.from({ length: suffixLen }, () => pick(LETTERS.split(""))).join("");
      const value = `${area()}${num}${suffix}`;
      if (!usedPlates.has(value)) {
        usedPlates.add(value);
        return value;
      }
    }
  };

  return Array.from({ length: count }, (_, i) => {
    const n = String(i + 1).padStart(4, "0");
    const name = rand() < 0.15 ? pick(FIRST) : `${pick(FIRST)} ${pick(LAST)}`;
    const vehicleCount = rand() < 0.2 ? 2 : 1;
    const source = pick(SOURCES);
    return {
      id: `smp_cus_${n}`,
      name,
      phone: `6281200000${String(i).padStart(4, "0")}`,
      source,
      tags: source === "COMMUNITY" ? ["Sirioners"] : [],
      vehicles: Array.from({ length: vehicleCount }, (_, v) => {
        const gen = pick(generations);
        const toYear = gen.toYear ?? 2026;
        return {
          id: `smp_veh_${n}_${v + 1}`,
          plate: plate(),
          generation: gen.code,
          year: gen.fromYear + Math.floor(rand() * (toYear - gen.fromYear + 1)),
          // Sirion 2022 ke atas hanya D-CVT (otomatis). rand() tetap dipanggil supaya urutan acak (plat, dll.) tidak bergeser.
          transmission: rand() < 0.65 && gen.code !== "SIRION-22" ? "MT" : "AT",
          color: pick(COLORS),
          lastOdometer: 20_000 + Math.floor(rand() * 160_000),
        };
      }),
    };
  });
}
