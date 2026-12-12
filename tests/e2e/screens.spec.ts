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
    await page.setViewportSize({ width: size.width, height: size.height });
    const shot = (label: string) => page.screenshot({ path: `test-results/screens/${size.name}-${label}.png`, fullPage: true });

    await page.goto("/");
    // Tanpa scroll horizontal (SPEC 11.8).
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(size.width);
    await shot("publik-beranda");

    await page.goto("/masuk");
    await shot("masuk");

    await page.getByLabel("Email").fill(process.env.SEED_OWNER_EMAIL ?? "");
    await page.getByLabel("Kata sandi").fill(process.env.SEED_OWNER_PASSWORD ?? "");
    await page.getByRole("button", { name: "Masuk" }).click();
    await expect(page.getByRole("heading", { name: "Hari Ini", exact: true })).toBeVisible();
    await shot("admin-hari-ini-terang");

    await page.evaluate(() => localStorage.setItem("theme", "dark"));
    await page.reload();
    await expect(page.locator("html.dark")).toHaveCount(1);
    await shot("admin-hari-ini-gelap");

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
