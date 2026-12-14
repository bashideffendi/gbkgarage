import { createHash, timingSafeEqual } from "node:crypto";

// Endpoint /api/cron/* hanya untuk GitHub Actions (CLAUDE.md aturan 9).

/** Bandingkan header x-cron-secret dengan CRON_SECRET secara constant-time. Secret kosong/pendek selalu ditolak. */
export function isValidCronSecret(provided: string | null, expected: string | undefined = process.env.CRON_SECRET): boolean {
  if (!expected || expected.length < 16 || !provided) return false;
  // Hash dulu supaya panjang selalu sama (timingSafeEqual mensyaratkan panjang sama).
  const a = createHash("sha256").update(provided).digest();
  const b = createHash("sha256").update(expected).digest();
  return timingSafeEqual(a, b);
}
