import { randomBytes } from "node:crypto";

// Token portal pelanggan (CLAUDE.md aturan 7): 32 byte acak → 43 karakter base64url.
const TOKEN_BYTES = 32;
const TOKEN_SHAPE = /^[A-Za-z0-9_-]{43}$/;

export function generateToken(): string {
  return randomBytes(TOKEN_BYTES).toString("base64url");
}

/** Cek bentuk saja, sebelum query DB. Token yang bentuknya salah langsung ditolak. */
export function isTokenShape(value: string): boolean {
  return TOKEN_SHAPE.test(value);
}

/** Token dengan masa berlaku: null = tanpa batas. */
export function isTokenExpired(expiresAt: Date | null, now: Date = new Date()): boolean {
  return expiresAt !== null && expiresAt.getTime() <= now.getTime();
}
