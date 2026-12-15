import type { BankSettings, BrandSettings, BusinessProfile, Schedule } from "@/modules/settings/schema";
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
  primaryColor: "#C8102E",
};

