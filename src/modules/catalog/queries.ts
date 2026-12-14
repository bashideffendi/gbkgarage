import { productPhotos } from "./photos";
import { db, isDbUnreachableAtBuild } from "@/lib/db";
import { assertCan, can, type AuthUser } from "@/lib/rbac";

export type WebsiteService = {
  id: string;
  slug: string;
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
        slug: true,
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

/** Semua jasa aktif (termasuk yang tidak tampil di website) untuk formulir tim. */
export async function listActiveServices(user: AuthUser) {
  assertCan(user, "booking.read");
  return db.serviceItem.findMany({
    where: { active: true },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    take: 200,
    select: { id: true, name: true, category: true, price: true, priceIsFrom: true, durationMin: true },
  });
}

export type CatalogPick = { id: string; kind: "LABOR" | "PART"; name: string; hint: string; price: number | null };

/** Pilihan jasa & part untuk estimasi. Harga hanya untuk peran yang boleh melihat harga (MEKANIK tidak). */
export async function listCatalogPicks(user: AuthUser): Promise<CatalogPick[]> {
  assertCan(user, "catalog.read");
  const showPrice = can(user.role, "price.read");
  const [services, products] = await Promise.all([
    db.serviceItem.findMany({ where: { active: true }, orderBy: [{ sortOrder: "asc" }, { name: "asc" }], take: 300, select: { id: true, name: true, category: true, price: true } }),
    db.product.findMany({ where: { active: true }, orderBy: { name: "asc" }, take: 1000, select: { id: true, name: true, sku: true, price: true } }),
  ]);
  return [
    ...services.map((s) => ({ id: s.id, kind: "LABOR" as const, name: s.name, hint: s.category, price: showPrice ? s.price : null })),
    ...products.map((p) => ({ id: p.id, kind: "PART" as const, name: p.name, hint: p.sku, price: showPrice ? p.price : null })),
  ];
}

// ── Admin katalog ──

export async function listAdminServices(user: AuthUser) {
  assertCan(user, "catalog.write");
  return db.serviceItem.findMany({
    orderBy: [{ active: "desc" }, { sortOrder: "asc" }, { name: "asc" }],
    take: 500,
    select: { id: true, name: true, category: true, kind: true, price: true, priceIsFrom: true, durationMin: true, description: true, showOnWebsite: true, active: true },
  });
}
export type AdminService = Awaited<ReturnType<typeof listAdminServices>>[number];

/** Produk untuk admin. Harga modal (🔒) hanya untuk peran dengan cost.read. */
export async function listAdminProducts(user: AuthUser, q?: string) {
  assertCan(user, "catalog.write");
  const showCost = can(user.role, "cost.read");
  const term = q?.trim();
  const rows = await db.product.findMany({
    where: term ? { OR: [{ name: { contains: term, mode: "insensitive" } }, { sku: { contains: term, mode: "insensitive" } }, { barcode: term }] } : undefined,
    orderBy: [{ active: "desc" }, { name: "asc" }],
    take: 500,
    select: {
      id: true,
      sku: true,
      barcode: true,
      name: true,
      categoryId: true,
      brand: true,
      compatibleGenerations: true,
      unit: true,
      price: true,
      costAvg: true,
      onHand: true,
      minStock: true,
      weightGram: true,
      description: true,
      showInStore: true,
      active: true,
      mediaIds: true,
      imageUrl: true,
    },
  });
  const photos = await productPhotos(db, rows);
  const reserved = await db.stockReservation.groupBy({ by: ["productId"], where: { status: "ACTIVE", productId: { in: rows.map((r) => r.id) } }, _sum: { qty: true } });
  const reservedMap = new Map(reserved.map((r) => [r.productId, r._sum.qty ?? 0]));
  return rows.map((row) => {
    const { costAvg, mediaIds, imageUrl, ...r } = row;
    void mediaIds;
    void imageUrl;
    return { ...r, costAvg: showCost ? costAvg : null, reserved: reservedMap.get(r.id) ?? 0, photo: photos.get(r.id) ?? null };
  });
}
export type AdminProduct = Awaited<ReturnType<typeof listAdminProducts>>[number];

export async function listProductCategories() {
  return db.productCategory.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }], select: { id: true, name: true } });
}

/** Jumlah produk aktif dengan stok di bawah/sama dengan minimum (minimum > 0). */
export async function countLowStock(user: AuthUser): Promise<number> {
  if (!can(user.role, "catalog.write")) return 0;
  return db.product.count({ where: { active: true, minStock: { gt: 0 }, onHand: { lte: db.product.fields.minStock } } });
}
