import { db, isDbUnreachableAtBuild } from "@/lib/db";
import { getAvailable, stockStatus } from "@/lib/stock";
import { productPhotos, type ProductPhoto } from "./photos";

// Query toko publik. costAvg (harga modal) tidak pernah ikut di select ini (CLAUDE.md aturan 6).

export type StockState = ReturnType<typeof stockStatus>;

export type StoreProduct = {
  id: string;
  slug: string;
  name: string;
  categorySlug: string;
  categoryName: string;
  compatibleGenerations: string[];
  unit: string;
  price: number;
  weightGram: number;
  imageUrl: string | null;
  stock: StockState;
};

export type StoreProductDetail = StoreProduct & { sku: string; description: string | null };
export type StoreCategory = { slug: string; name: string };

const publicSelect = {
  id: true,
  slug: true,
  name: true,
  compatibleGenerations: true,
  unit: true,
  price: true,
  weightGram: true,
  imageUrl: true,
  mediaIds: true,
  minStock: true,
  category: { select: { slug: true, name: true } },
} as const;

type PublicRow = {
  id: string;
  slug: string;
  name: string;
  compatibleGenerations: string[];
  unit: string;
  price: number;
  weightGram: number;
  imageUrl: string | null;
  mediaIds: string[];
  minStock: number;
  category: { slug: string; name: string };
};

function toStoreProduct(row: PublicRow, available: Map<string, number>, photos: Map<string, ProductPhoto>): StoreProduct {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    categorySlug: row.category.slug,
    categoryName: row.category.name,
    compatibleGenerations: row.compatibleGenerations,
    unit: row.unit,
    price: row.price,
    weightGram: row.weightGram,
    imageUrl: photos.get(row.id)?.full ?? null,
    stock: stockStatus(available.get(row.id) ?? 0, row.minStock),
  };
}

const visible = { active: true, showInStore: true } as const;

/** Semua produk toko + kategori yang punya produk. Gagal dibaca → kosong (halaman menampilkan state error/empty). */
export async function listStoreCatalog(): Promise<{ products: StoreProduct[]; categories: StoreCategory[]; failed: boolean }> {
  if (isDbUnreachableAtBuild()) return { products: [], categories: [], failed: false };
  try {
    const rows = await db.product.findMany({
      where: visible,
      orderBy: [{ category: { sortOrder: "asc" } }, { name: "asc" }],
      take: 500,
      select: publicSelect,
    });
    const available = await getAvailable(
      db,
      rows.map((r) => r.id),
    );
    const photos = await productPhotos(db, rows);
    const products = rows.map((r) => toStoreProduct(r, available, photos));
    const categories = [...new Map(products.map((p) => [p.categorySlug, { slug: p.categorySlug, name: p.categoryName }])).values()];
    return { products, categories, failed: false };
  } catch (error) {
    console.error("[store] gagal membaca katalog", error);
    return { products: [], categories: [], failed: true };
  }
}

export async function getStoreProduct(slug: string): Promise<StoreProductDetail | null> {
  if (isDbUnreachableAtBuild()) return null;
  const row = await db.product.findFirst({
    where: { slug, ...visible },
    select: { ...publicSelect, sku: true, description: true },
  });
  if (!row) return null;
  const available = await getAvailable(db, [row.id]);
  const photos = await productPhotos(db, [row]);
  return { ...toStoreProduct(row, available, photos), sku: row.sku, description: row.description };
}

/** Data terbaru untuk isi keranjang (harga dan stok bisa berubah sejak ditambahkan). */
export async function getCartProducts(ids: string[]): Promise<StoreProduct[]> {
  const unique = [...new Set(ids)].slice(0, 50);
  if (unique.length === 0) return [];
  const rows = await db.product.findMany({ where: { id: { in: unique }, ...visible }, select: publicSelect });
  const available = await getAvailable(
    db,
    rows.map((r) => r.id),
  );
  const photos = await productPhotos(db, rows);
  return rows.map((r) => toStoreProduct(r, available, photos));
}
