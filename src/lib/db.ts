import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";

// Satu PrismaClient per proses. Pool kecil karena RAM Railway 0,5 GB.
// Timeout koneksi longgar karena database bisa sedang tidur (SPEC 13).

const BUILD_PHASE = "phase-production-build";

/**
 * URL koneksi. Saat `next build` di Railway, jaringan privat belum tersedia, jadi pakai `DATABASE_PUBLIC_URL`
 * (TCP proxy Postgres) kalau diisi. Dengan begitu halaman ISR hasil build sudah berisi data asli, bukan halaman
 * kosong yang tampil lagi setiap service bangun dari tidur (D122).
 */
export function databaseUrl(env: Record<string, string | undefined> = process.env): string | undefined {
  if (env.NEXT_PHASE === BUILD_PHASE && env.DATABASE_PUBLIC_URL) return env.DATABASE_PUBLIC_URL;
  return env.DATABASE_URL;
}

function createClient() {
  const connectionString = databaseUrl();
  // Tidak melempar saat import, supaya build tetap jalan; query akan gagal dengan pesan koneksi.
  if (!connectionString) console.warn("[db] DATABASE_URL belum diatur.");
  const adapter = new PrismaPg({
    connectionString,
    max: 5,
    connectionTimeoutMillis: 20_000,
    idleTimeoutMillis: 30_000,
  });
  return new PrismaClient({ adapter });
}

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const db = globalForPrisma.prisma ?? createClient();
globalForPrisma.prisma = db;

export type Db = typeof db;
export type Tx = Parameters<Parameters<Db["$transaction"]>[0]>[0];

/**
 * Saat `next build` di Railway, jaringan privat (`*.railway.internal`) belum tersedia, jadi DB tidak bisa dibaca.
 * Halaman ISR lalu memakai fallback saat build dan diperbarui di runtime. Build lokal dan e2e tetap membaca DB.
 */
export function isDbUnreachableAtBuild(env: Record<string, string | undefined> = process.env): boolean {
  return env.NEXT_PHASE === BUILD_PHASE && /\.railway\.internal\b/.test(databaseUrl(env) ?? "");
}
