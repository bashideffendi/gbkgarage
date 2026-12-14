import type { MetadataRoute } from "next";
import { absoluteUrl } from "@/config/site";
import { listStoreCatalog } from "@/modules/catalog/store-queries";

export const revalidate = 3600;

const STATIC_PAGES: Array<{ path: string; priority: number; changeFrequency: "weekly" | "monthly" | "yearly" }> = [
  { path: "/", priority: 1, changeFrequency: "weekly" },
  { path: "/layanan", priority: 0.9, changeFrequency: "monthly" },
  { path: "/booking", priority: 0.9, changeFrequency: "monthly" },
  { path: "/toko", priority: 0.8, changeFrequency: "weekly" },
  { path: "/kontak", priority: 0.7, changeFrequency: "monthly" },
  { path: "/ulasan", priority: 0.6, changeFrequency: "weekly" },
  { path: "/privasi", priority: 0.2, changeFrequency: "yearly" },
  { path: "/ketentuan", priority: 0.2, changeFrequency: "yearly" },
];

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const { products } = await listStoreCatalog();
  return [
    ...STATIC_PAGES.map((p) => ({ url: absoluteUrl(p.path), changeFrequency: p.changeFrequency, priority: p.priority })),
    ...products.map((p) => ({ url: absoluteUrl(`/toko/p/${p.slug}`), changeFrequency: "weekly" as const, priority: 0.6 })),
  ];
}
