import { expect, test, type Page } from "@playwright/test";
import { login } from "./helpers";

// Foto produk: diunggah dari Katalog (bucket, WebP), tampil sebagai thumbnail di tabel dan di toko.

async function pngBuffer(page: Page): Promise<Buffer> {
  const dataUrl = await page.evaluate(() => {
    const c = document.createElement("canvas");
    c.width = 600;
    c.height = 600;
    const g = c.getContext("2d")!;
    g.fillStyle = "#0b5c8a";
    g.fillRect(0, 0, 600, 600);
    g.fillStyle = "#fff";
    g.fillRect(150, 150, 300, 300);
    return c.toDataURL("image/png");
  });
  return Buffer.from(dataUrl.split(",")[1]!, "base64");
}

test("OWNER mengunggah foto produk, thumbnail tampil di katalog", async ({ page }) => {
  test.setTimeout(120_000);
  await login(page, "OWNER");
  await page.goto("/admin/katalog?tab=produk&q=Busi");
  const row = page.getByRole("row").filter({ hasText: /Busi/i }).first();
  await row.getByRole("button", { name: /^Ubah /i }).click();
  const sheet = page.getByRole("dialog");
  await expect(sheet.getByText("Foto Produk", { exact: true })).toBeVisible();
  await sheet.getByLabel("Pilih foto produk").setInputFiles({ name: "busi.png", mimeType: "image/png", buffer: await pngBuffer(page) });
  await expect(page.getByText("Foto produk tersimpan.")).toBeVisible({ timeout: 30_000 });
  await page.keyboard.press("Escape");

  const img = page.getByRole("row").filter({ hasText: /Busi/i }).first().getByRole("img").first();
  await expect(img).toHaveAttribute("src", /^\/media\/.+-thumb\.(webp|jpg)$/);
  const res = await page.request.get((await img.getAttribute("src"))!);
  expect(res.ok()).toBe(true);
});
