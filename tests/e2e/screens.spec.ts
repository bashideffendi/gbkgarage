import { expect, test } from "@playwright/test";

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
    await expect(page.getByPlaceholder("Ketik nama halaman atau perintah…")).toBeVisible();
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
