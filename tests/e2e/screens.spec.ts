import { devices, expect, test } from "@playwright/test";
import { docPeriod } from "../../src/lib/doc-number";
import { login } from "./helpers";

// Screenshot untuk review checklist SPEC 11.8. Hanya jalan kalau diminta:
//   SCREENSHOTS=1 pnpm test:e2e tests/e2e/screens.spec.ts
// Hasil: test-results/screens/*.png (tidak di-commit).

test.skip(!process.env.SCREENSHOTS, "Set SCREENSHOTS=1 untuk mengambil screenshot.");

const SIZES = [
  { name: "360", width: 360, height: 800 },
  { name: "1440", width: 1440, height: 900 },
];

for (const size of SIZES) {
  test(`screenshot ${size.name}px`, async ({ page }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width: size.width, height: size.height });
    const shot = (label: string) => page.screenshot({ path: `test-results/screens/${size.name}-${label}.png`, fullPage: true });

    await page.goto("/");
    // Tanpa scroll horizontal (SPEC 11.8).
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(size.width);
    await shot("publik-beranda");

    for (const [path, label] of [
      ["/layanan", "publik-layanan"],
      ["/kontak", "publik-kontak"],
      ["/ketentuan", "publik-ketentuan"],
    ] as const) {
      await page.goto(path);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(size.width);
      await shot(label);
    }

    await page.goto("/booking?layanan=servis-berkala");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(size.width);
    await shot("publik-booking");

    // Booking contoh untuk halaman /b/ dan dashboard booking.
    await page.getByRole("radiogroup", { name: "Pilih jam" }).getByText(/^(Tersedia|Sisa \d+)$/).first().click();
    await page.getByLabel("Nama").fill("Budi Santoso");
    await page.getByLabel("Nomor HP (WhatsApp)").fill(`0857-2222-${size.width}`);
    await page.getByLabel("Plat nomor").fill(`AD ${size.width} SC`);
    await page.getByRole("combobox", { name: "Generasi Sirion" }).click();
    await page.getByRole("option", { name: "Sirion 2015–2018" }).click();
    await page.getByLabel("Keluhan atau catatan").fill("AC kurang dingin, bunyi di kaki-kaki depan");
    await page.waitForTimeout(3_100);
    await page.getByRole("button", { name: "Kirim booking" }).click();
    await expect(page).toHaveURL(/\/b\//);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(size.width);
    await shot("portal-booking");

    await page.goto("/masuk");
    await shot("masuk");

    await page.getByLabel("Email").fill(process.env.SEED_OWNER_EMAIL ?? "");
    await page.getByLabel("Kata sandi").fill(process.env.SEED_OWNER_PASSWORD ?? "");
    await page.getByRole("button", { name: "Masuk" }).click();
    await expect(page.getByRole("heading", { name: "Hari Ini", exact: true })).toBeVisible();
    await shot("admin-hari-ini-terang");

    await page.goto("/admin/booking");
    await expect(page.getByRole("heading", { name: "Booking", exact: true })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(size.width);
    await shot("admin-booking-hari");
    await page.getByRole("link", { name: "Minggu" }).click();
    await expect(page).toHaveURL(/tampilan=minggu/);
    await shot("admin-booking-minggu");
    await page.goto("/admin/booking?baru=1");
    await expect(page.getByRole("dialog", { name: "Booking baru" })).toBeVisible();
    await page.waitForTimeout(400);
    await page.screenshot({ path: `test-results/screens/${size.name}-admin-booking-baru.png` });

    await page.evaluate(() => localStorage.setItem("theme", "dark"));
    await page.reload();
    await expect(page.locator("html.dark")).toHaveCount(1);
    await shot("admin-hari-ini-gelap");

    await page.goto("/admin/booking");
    await shot("admin-booking-gelap");

    await page.goto("/admin/notifikasi");
    await expect(page.getByRole("heading", { name: "Notifikasi", exact: true })).toBeVisible();
    await shot("admin-notifikasi-gelap");

    await page.goto("/admin/audit");
    await expect(page.getByRole("heading", { name: "Audit log" })).toBeVisible();
    await shot("admin-audit-gelap");

    await page.keyboard.press("Control+K");
    await expect(page.getByPlaceholder(/Ketik nama halaman/)).toBeVisible();
    await page.waitForTimeout(300);
    await page.screenshot({ path: `test-results/screens/${size.name}-command-palette.png` });
    await page.keyboard.press("Escape");

    if (size.width < 768) {
      await page.getByRole("button", { name: "Buka atau tutup menu" }).click();
      await page.waitForTimeout(300);
      await page.screenshot({ path: `test-results/screens/${size.name}-menu.png` });
    }
  });
}

// F2: layar bengkel. Memakai WO yang dibuat f2-workshop.spec.ts (berjalan lebih dulu).
for (const size of SIZES) {
  test(`screenshot bengkel ${size.name}px`, async ({ page, browser }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width: size.width, height: size.height });
    const shot = (label: string, p = page) => p.screenshot({ path: `test-results/screens/${size.name}-${label}.png`, fullPage: true });
    const noHScroll = async (p = page) => expect(await p.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(size.width);

    await login(page, "ADMIN");
    await expect(page).toHaveURL(/\/admin$/);
    await shot("admin-hari-ini-bengkel");
    await page.goto("/admin/bengkel");
    await expect(page.getByRole("heading", { name: "Bengkel", exact: true })).toBeVisible();
    await shot("admin-bengkel");

    await page.keyboard.press("Control+K");
    await page.getByPlaceholder(/Ketik nama halaman/).fill(`W${docPeriod(new Date())}-0001`);
    await page.getByRole("option", { name: /^Buka W/ }).click();
    await expect(page).toHaveURL(/\/admin\/wo\//);
    const woPath = new URL(page.url()).pathname;
    await expect(page.getByRole("heading", { name: "Inspeksi" })).toBeVisible();
    await noHScroll();
    await shot("admin-wo-detail");
    const href = await page.getByRole("link", { name: "Halaman pelanggan" }).getAttribute("href");

    await page.goto(`${woPath}/kartu`);
    await shot("admin-wo-kartu");

    await page.goto("/admin/katalog?tab=produk");
    await noHScroll();
    await shot("admin-katalog-produk");
    await page.goto("/admin/katalog");
    await shot("admin-katalog-jasa");

    await page.evaluate(() => localStorage.setItem("theme", "dark"));
    await page.goto("/admin/bengkel");
    await expect(page.locator("html.dark")).toHaveCount(1);
    await shot("admin-bengkel-gelap");
    await page.goto(woPath);
    await shot("admin-wo-detail-gelap");

    // Pelanggan dan mekanik di HP (dan desktop untuk perbandingan).
    const ctx = await browser.newContext(size.width < 768 ? { ...devices["Pixel 7"], viewport: { width: 360, height: 800 } } : { viewport: { width: size.width, height: size.height } });
    const cp = await ctx.newPage();
    await cp.goto(href!);
    await expect(cp.getByRole("heading", { level: 1 })).toBeVisible();
    await noHScroll(cp);
    await shot("portal-servis", cp);
    await cp.goto("/s/token-yang-salah-sama-sekali-tidak-berlaku-123456");
    await shot("portal-servis-tidak-berlaku", cp);

    const mp = await ctx.newPage();
    await login(mp, "MEKANIK");
    await expect(mp).toHaveURL(/\/admin$/);
    await mp.goto("/admin/mekanik");
    await noHScroll(mp);
    await shot("mekanik-tugas", mp);
    await mp.goto(woPath.replace("/admin/wo/", "/admin/mekanik/wo/"));
    await noHScroll(mp);
    await shot("mekanik-wo", mp);
    await ctx.close();
  });
}
