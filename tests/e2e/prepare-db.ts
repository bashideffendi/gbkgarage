import { execSync } from "node:child_process";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../../src/generated/prisma/client";

// Menyiapkan DB khusus e2e: migrasi → kosongkan semua tabel → seed data contoh.
// Pengaman: hanya mau jalan di database yang namanya berakhiran "_test".

try {
  process.loadEnvFile();
} catch {
  // CI mengisi env sendiri
}

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL kosong.");
const dbName = new URL(url).pathname.slice(1);
if (!dbName.endsWith("_test")) {
  throw new Error(`Menolak menyiapkan DB "${dbName}": e2e hanya boleh memakai database berakhiran _test.`);
}

const env = { ...process.env, DATABASE_URL: url };
execSync("pnpm exec prisma migrate deploy", { stdio: "inherit", env });

const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });
const tables = await db.$queryRaw<Array<{ tablename: string }>>`
  SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
if (tables.length > 0) {
  const list = tables.map((t) => `"public"."${t.tablename.replace(/"/g, '""')}"`).join(", ");
  await db.$executeRawUnsafe(`TRUNCATE TABLE ${list} RESTART IDENTITY CASCADE`);
}
await db.$disconnect();

execSync("pnpm exec tsx prisma/seed.ts", { stdio: "inherit", env });
