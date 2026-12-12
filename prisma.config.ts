import { defineConfig } from "prisma/config";

// Prisma 7 tidak memuat .env otomatis. Node ≥ 21.7 punya loader bawaan, jadi tidak perlu dotenv.
try {
  process.loadEnvFile();
} catch {
  // .env tidak wajib ada (mis. di Railway, variabel datang dari environment).
}

const url = process.env.DATABASE_URL;

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  // `prisma generate` tidak butuh datasource; migrate/seed butuh DATABASE_URL.
  ...(url ? { datasource: { url } } : {}),
});
