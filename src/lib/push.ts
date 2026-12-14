import { sendNotification, setVapidDetails } from "web-push";

// Web Push (VAPID) ke tim, gratis tanpa layanan pihak ketiga (CLAUDE.md). Tanpa kunci VAPID → push dilewati,
// notifikasi tetap ada di pusat notifikasi dashboard (SPEC 8.1).

export type PushPayload = { title: string; body: string; href: string | null };
export type PushTarget = { endpoint: string; p256dh: string; auth: string };

let configured: boolean | null = null;

export function isPushConfigured(env: NodeJS.ProcessEnv = process.env): boolean {
  return !!(env.NEXT_PUBLIC_VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY && env.VAPID_SUBJECT);
}

function ensureVapid(): boolean {
  if (configured !== null) return configured;
  configured = isPushConfigured();
  if (configured) {
    setVapidDetails(process.env.VAPID_SUBJECT!, process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!, process.env.VAPID_PRIVATE_KEY!);
  }
  return configured;
}

/** Isi push tidak boleh memuat nomor HP atau nominal (terbaca di layar kunci). Dipotong supaya ringkas. */
export function pushBody(payload: PushPayload): string {
  return JSON.stringify({
    title: payload.title.slice(0, 80),
    body: payload.body.slice(0, 160),
    href: payload.href && payload.href.startsWith("/") ? payload.href : "/admin",
  });
}

/**
 * Kirim ke beberapa perangkat. Mengembalikan endpoint yang sudah mati (404/410) supaya dihapus pemanggil.
 * Tidak pernah melempar: push gagal tidak boleh membatalkan aksi utama.
 */
export async function sendPush(targets: PushTarget[], payload: PushPayload): Promise<{ sent: number; gone: string[] }> {
  if (targets.length === 0 || !ensureVapid()) return { sent: 0, gone: [] };
  const body = pushBody(payload);
  const gone: string[] = [];
  let sent = 0;
  await Promise.all(
    targets.map(async (t) => {
      try {
        await sendNotification({ endpoint: t.endpoint, keys: { p256dh: t.p256dh, auth: t.auth } }, body, { TTL: 60 * 60 * 12, timeout: 5000 });
        sent++;
      } catch (error) {
        const status = (error as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410) gone.push(t.endpoint);
        else console.warn("[push] gagal", status ?? error);
      }
    }),
  );
  return { sent, gone };
}
