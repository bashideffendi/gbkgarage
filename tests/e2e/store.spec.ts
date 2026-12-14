import { expect, test } from "@playwright/test";

// Alur kritis toko (SPEC 15, F4): produk → keranjang → checkout → halaman pesanan bertoken.

test("pelanggan membeli part lalu melihat halaman pesanan", async ({ page }) => {
  await page.goto("/toko?generasi=SIRION-15");
  await expect(page.getByRole("heading", { name: "Sparepart Daihatsu Sirion" })).toBeVisible();
  await expect(page.getByText(/part cocok untuk Sirion 2015–2018/)).toBeVisible();

  await page.getByRole("link", { name: /Kampas rem depan/i }).first().click();
  await expect(page.getByRole("heading", { name: "Kampas rem depan, 1 set" })).toBeVisible();
  await page.getByRole("button", { name: "Tambah jumlah" }).click();
  await page.getByRole("button", { name: "Tambah ke keranjang" }).click();
  await expect(page.getByRole("link", { name: "Keranjang, 2 barang" })).toBeVisible();

  await page.goto("/keranjang");
  await expect(page.getByText("Rp570.000").first()).toBeVisible();
  await page.getByRole("link", { name: /Lanjut ke checkout/i }).click();

  // Validasi di browser: kosong → pesan di kolom yang perlu diperbaiki.
  await page.getByRole("button", { name: "Buat pesanan" }).click();
  await expect(page.getByText("Isi nama minimal 2 huruf.")).toBeVisible();

  await page.getByLabel("Nama").fill("Pembeli E2E");
  await page.getByLabel("Nomor HP (WhatsApp)").fill("0812-0000-9999");
  await page.waitForTimeout(3_100); // waktu isi minimal (anti bot)
  await page.getByRole("button", { name: "Buat pesanan" }).click();

  await expect(page).toHaveURL(/\/o\/[A-Za-z0-9_-]{43}$/);
  await expect(page.getByRole("heading", { name: /^T\d{4}-\d{4}$/i })).toBeVisible();
  await expect(page.getByText("Menunggu pembayaran", { exact: true })).toBeVisible();
  await expect(page.getByText("Rekening di bawah masih contoh. Jangan transfer.")).toBeVisible();
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);

  // Keranjang dikosongkan setelah pesanan dibuat.
  await page.goto("/keranjang");
  await expect(page.getByText("Keranjang masih kosong")).toBeVisible();
});

test("link pesanan yang salah tidak membuka apa pun", async ({ page }) => {
  const response = await page.goto("/o/token-yang-tidak-ada");
  expect(response?.status()).toBe(404);
  await expect(page.getByText("Link pesanan tidak ditemukan")).toBeVisible();
});
