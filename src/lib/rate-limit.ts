import type { Tx } from "./db";
import { db } from "./db";

// Rate limit endpoint publik di tabel RateLimit (bukan memori, SPEC 10.2). Jendela tetap per IP.

/** Kunci jendela: "<scope>:<ip>:<awal jendela>". */
export function rateLimitKey(scope: string, ip: string | null, now: Date, windowSeconds: number) {
  const windowStart = Math.floor(now.getTime() / 1000 / windowSeconds) * windowSeconds;
  return { key: `${scope}:${ip ?? "unknown"}:${windowStart}`, expiresAt: new Date((windowStart + windowSeconds) * 1000) };
}

/** Tambah hitungan. true = masih boleh, false = sudah lewat batas. */
export async function hitRateLimit(
  scope: string,
  ip: string | null,
  limit: number,
  windowSeconds: number,
  client: Tx | typeof db = db,
  now = new Date(),
): Promise<boolean> {
  const { key, expiresAt } = rateLimitKey(scope, ip, now, windowSeconds);
  const rows = await client.$queryRaw<Array<{ count: number }>>`
    INSERT INTO rate_limit (key, count, "expiresAt") VALUES (${key}, 1, ${expiresAt})
    ON CONFLICT (key) DO UPDATE SET count = rate_limit.count + 1
    RETURNING count`;
  return (rows[0]?.count ?? 0) <= limit;
}
