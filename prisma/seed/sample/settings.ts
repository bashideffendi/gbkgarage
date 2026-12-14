import type { BankSettings, BrandSettings, BusinessProfile, Generation, Schedule } from "@/modules/settings/schema";
import type { SampleFlag } from "@/lib/labels";

// Nilai contoh untuk pertanyaan terbuka di SPEC bagian 16 (lihat 12.1). Diganti lewat Pengaturan.

export const sampleFlags: SampleFlag[] = ["schedule", "catalog", "brand", "bank", "content"];

export const businessProfile: BusinessProfile = {
  name: "GBK Garage",
  fullName: "GBK Garage Sirioners",
  address: "Perumahan Griya Batas Kota, Jl. Dukuh No. 8, RT 03/RW 12, Makamhaji",
  city: "Kartasura, Sukoharjo 57161",
  mapsUrl: "https://maps.app.goo.gl/71eNYp4RgA6BxH8dA",
  waNumber: "6281351686832",
};

const weekday = { open: "08:00", close: "16:00", breaks: [{ start: "12:00", end: "13:00" }] };

export const schedule: Schedule = {
  days: [
    { open: null, close: null, breaks: [] }, // Minggu tutup
    weekday,
    weekday,
    weekday,
    weekday,
    { open: "08:00", close: "16:00", breaks: [{ start: "11:30", end: "13:00" }] }, // Jumat
    weekday,
  ],
  slotMinutes: 60,
  capacityPerSlot: 2,
  minLeadMinutes: 120,
  maxDaysAhead: 30,
};

export const bank: BankSettings = {
  accounts: [{ bank: "Bank Contoh", number: "0000000000", holder: "GBK Garage" }],
  qrisMediaKey: null,
};

export const brand: BrandSettings = {
  wordmark: "GBK Garage",
  logoMediaKey: null,
  primaryColor: "#0B5C8A",
};

// Rentang tahun perkiraan; wajib dicek pemilik bengkel (T2).
export const generations: Generation[] = [
  { code: "SIRION-07", label: "Sirion 2007–2011", fromYear: 2007, toYear: 2011 },
  { code: "SIRION-11", label: "Sirion 2011–2015", fromYear: 2011, toYear: 2015 },
  { code: "SIRION-15", label: "Sirion 2015–2018", fromYear: 2015, toYear: 2018 },
  { code: "SIRION-18", label: "Sirion 2018–sekarang", fromYear: 2018, toYear: null },
];
