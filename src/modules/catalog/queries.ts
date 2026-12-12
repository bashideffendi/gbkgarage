import { db, isDbUnreachableAtBuild } from "@/lib/db";

export type WebsiteService = {
  id: string;
  name: string;
  category: string;
  price: number;
  priceIsFrom: boolean;
  durationMin: number;
  description: string | null;
};

/** Jasa yang tampil di website (aktif + showOnWebsite), urut sortOrder. Gagal dibaca → daftar kosong. */
export async function listWebsiteServices(): Promise<WebsiteService[]> {
  if (isDbUnreachableAtBuild()) return [];
  try {
    return await db.serviceItem.findMany({
      where: { active: true, showOnWebsite: true },
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      take: 100,
      select: {
        id: true,
        name: true,
        category: true,
        price: true,
        priceIsFrom: true,
        durationMin: true,
        description: true,
      },
    });
  } catch (error) {
    console.error("[catalog] gagal membaca katalog jasa", error);
    return [];
  }
}

/** Kelompokkan per kategori, urutan kategori mengikuti jasa pertama di kategori itu. */
export function groupByCategory<T extends { category: string }>(items: T[]): Array<{ category: string; items: T[] }> {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const list = groups.get(item.category);
    if (list) list.push(item);
    else groups.set(item.category, [item]);
  }
  return [...groups].map(([category, list]) => ({ category, items: list }));
}
