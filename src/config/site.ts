// Fallback statis. Data utama ada di tabel Setting (business.profile, brand, dsb.).
export const siteConfig = {
  name: "GBK Garage",
  fullName: "GBK Garage Sirioners",
  city: "Kartasura, Sukoharjo",
  description: "Bengkel spesialis Daihatsu Sirion di Kartasura, Sukoharjo.",
} as const;

/** URL absolut untuk link di pesan WA dan file kalender. */
export function absoluteUrl(path: string): string {
  const base = (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/+$/, "");
  return `${base}${path.startsWith("/") ? path : `/${path}`}`;
}
