// Fallback statis. Data utama ada di tabel Setting (business.profile, brand, dsb.).
export const siteConfig = {
  name: "GBK Garage",
  fullName: "GBK Garage Sirioners",
  city: "Kartasura, Sukoharjo",
  // Profil asli (Google Business Profile). Dipakai saat Setting belum terbaca, mis. halaman hasil build.
  address: "Perumahan Griya Batas Kota, Jl. Dukuh No. 8, RT 03/RW 12, Makamhaji",
  fullCity: "Kartasura, Sukoharjo 57161",
  mapsUrl: "https://maps.app.goo.gl/71eNYp4RgA6BxH8dA",
  waNumber: "6281351686832",
  description:
    "Bengkel spesialis Daihatsu Sirion di Kartasura, Sukoharjo (Solo Raya). Servis berkala, kaki-kaki, transmisi otomatis dan CVT, serta sparepart Sirion 2007 hingga model terbaru.",
} as const;

/** URL absolut untuk link di pesan WA dan file kalender. */
export function absoluteUrl(path: string): string {
  const base = (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/+$/, "");
  return `${base}${path.startsWith("/") ? path : `/${path}`}`;
}
