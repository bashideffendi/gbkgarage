import type { Db, Tx } from "@/lib/db";
import { mediaUrl, thumbKeyOf } from "@/modules/media/service";

// Foto produk: foto utama = mediaIds[0] di bucket. Fallback ke foto contoh statis (imageUrl, DECISIONS D23).

export type ProductPhoto = { full: string; thumb: string };
type PhotoRow = { id: string; mediaIds: string[]; imageUrl: string | null };

/** Peta productId → foto. Satu query untuk semua baris; produk tanpa foto tidak ada di peta. */
export async function productPhotos(db: Db | Tx, rows: PhotoRow[]): Promise<Map<string, ProductPhoto>> {
  const firstIds = rows.map((r) => r.mediaIds[0]).filter((id): id is string => Boolean(id));
  const media = firstIds.length
    ? await db.media.findMany({ where: { id: { in: firstIds }, confirmedAt: { not: null } }, select: { id: true, key: true } })
    : [];
  const keyById = new Map(media.map((m) => [m.id, m.key]));
  const out = new Map<string, ProductPhoto>();
  for (const row of rows) {
    const key = row.mediaIds[0] ? keyById.get(row.mediaIds[0]) : undefined;
    if (key) out.set(row.id, { full: mediaUrl(key), thumb: mediaUrl(thumbKeyOf(key)) });
    else if (row.imageUrl) out.set(row.id, { full: row.imageUrl, thumb: row.imageUrl });
  }
  return out;
}
