import type { Tx } from "@/lib/db";
import { db } from "@/lib/db";
import { sendPush, type PushPayload } from "@/lib/push";
import type { Role } from "@/lib/rbac";

// Notifikasi tim: baris Notification (pusat notifikasi) dibuat di dalam transaksi,
// push dikirim setelah transaksi selesai lewat deliverPush().

export type Note = PushPayload & { userIds: string[] };

/** Buat Notification untuk semua user aktif dengan peran tertentu (+ user tambahan). */
export async function notifyRoles(tx: Tx, roles: Role[], payload: PushPayload, extraUserIds: string[] = []): Promise<Note> {
  const users = await tx.user.findMany({
    where: { active: true, OR: [{ role: { in: roles } }, { id: { in: extraUserIds } }] },
    select: { id: true },
    take: 50,
  });
  const userIds = users.map((u) => u.id);
  if (userIds.length > 0) await tx.notification.createMany({ data: userIds.map((userId) => ({ userId, ...payload })) });
  return { ...payload, userIds };
}

export async function notifyUsers(tx: Tx, userIds: string[], payload: PushPayload): Promise<Note> {
  return notifyRoles(tx, [], payload, userIds);
}

/** Kirim push untuk notifikasi yang sudah tersimpan. Aman dipanggil walau VAPID belum diatur. */
export async function deliverPush(notes: Note | Note[] | null | undefined): Promise<void> {
  const list = (Array.isArray(notes) ? notes : [notes]).filter((n): n is Note => !!n && n.userIds.length > 0);
  for (const note of list) {
    try {
      const subs = await db.pushSubscription.findMany({ where: { userId: { in: note.userIds } }, select: { endpoint: true, p256dh: true, auth: true }, take: 200 });
      const { gone } = await sendPush(subs, note);
      if (gone.length > 0) await db.pushSubscription.deleteMany({ where: { endpoint: { in: gone } } });
    } catch (error) {
      console.warn("[push] deliver gagal", error);
    }
  }
}
