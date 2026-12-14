import { defineConfig, devices } from "@playwright/test";

try {
  process.loadEnvFile();
} catch {
  // CI mengisi env sendiri
}

const PORT = 3100;
const baseURL = `http://localhost:${PORT}`;
const testDatabaseUrl = process.env.DATABASE_URL_TEST;
/** Secret cron khusus e2e (bukan rahasia; server e2e hanya jalan lokal). */
export const E2E_CRON_SECRET = "e2e-cron-secret-0123456789abcdef";

if (!testDatabaseUrl) throw new Error("DATABASE_URL_TEST belum diatur (lihat .env.example).");

// Server e2e = build produksi + start (bukan `pnpm dev`, lihat CLAUDE.md).
// DB test disiapkan dulu di perintah yang sama, supaya halaman statis di-build dari data seed.
export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? "github" : "list",
  use: {
    baseURL,
    locale: "id-ID",
    timezoneId: "Asia/Jakarta",
    trace: "retain-on-failure",
  },
  projects: [
    {
      name: "desktop",
      // Lokal memakai Edge bawaan Windows; CI memasang Chromium sendiri.
      // PW_CHROMIUM_PATH: pakai Chromium yang sudah terpasang (mis. sandbox cloud) tanpa `playwright install`.
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 1440, height: 900 },
        channel: process.env.CI || process.env.PW_CHROMIUM_PATH ? undefined : "msedge",
        launchOptions: process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : undefined,
      },
    },
  ],
  webServer: {
    command: `pnpm exec tsx tests/e2e/prepare-db.ts && pnpm build && pnpm start -p ${PORT}`,
    url: `${baseURL}/masuk`,
    timeout: 300_000,
    reuseExistingServer: false,
    stdout: "ignore",
    stderr: "pipe",
    env: {
      DATABASE_URL: testDatabaseUrl,
      BETTER_AUTH_URL: baseURL,
      NEXT_PUBLIC_SITE_URL: baseURL,
      WA_DRY_RUN: "true",
      CRON_SECRET: E2E_CRON_SECRET,
      // Foto e2e disimpan di disk lokal (tanpa bucket), lihat DECISIONS D42.
      STORAGE_DRIVER: "local",
      LOCAL_STORAGE_DIR: ".data/e2e-media",
      // Tarif ongkir tiruan yang stabil (lib/ongkir mockRates), tanpa API eksternal.
      ONGKIR_PROVIDER: "mock",
    },
  },
});
