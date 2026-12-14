import type { Db, Tx } from "@/lib/db";
import { UserFacingError } from "@/lib/errors";
import { headObject, deleteObject, isStorageConfigured } from "@/lib/storage";
import { thumbKeyOf } from "./service";

/**
 * Konfirmasi foto setelah diunggah (SPEC 10.3 langkah 3): cek ukuran & jenis objek sebenarnya,
 * tandai confirmedAt untuk FULL dan THUMB. Yang tidak cocok dihapus.
 */
export async function confirmPhoto(tx: Tx | Db, input: { mediaId: string; ownerType: string; ownerId: string }) {
  const full = await tx.media.findUnique({ where: { id: input.mediaId } });
  if (!full || full.variant !== "FULL" || full.ownerType !== input.ownerType || full.ownerId !== input.ownerId) {
    throw new UserFacingError("Foto tidak dikenal. Coba unggah ulang.");
  }
  const thumb = await tx.media.findUnique({ where: { key: thumbKeyOf(full.key) } });
  if (!isStorageConfigured()) throw new UserFacingError("Penyimpanan foto belum diatur.");
  for (const row of [full, thumb]) {
    if (!row) continue;
    const head = await headObject(row.key);
    if (!head || head.contentType !== row.contentType || head.bytes !== row.bytes) {
      await deleteObject(row.key).catch(() => undefined);
      await tx.media.deleteMany({ where: { id: { in: [full.id, thumb?.id ?? ""] } } });
      throw new UserFacingError("Unggahan foto tidak lengkap. Coba unggah ulang.");
    }
  }
  const now = new Date();
  await tx.media.updateMany({ where: { id: { in: [full.id, ...(thumb ? [thumb.id] : [])] } }, data: { confirmedAt: now } });
  return full;
}
