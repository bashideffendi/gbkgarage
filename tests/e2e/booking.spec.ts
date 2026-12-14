import { expect, test } from "@playwright/test";
import { login } from "./helpers";

// Alur kritis F1: booking publik → notifikasi tim → admin konfirmasi → pesan WA berisi teks dan link yang benar.

test("pelanggan booking, admin mengonfirmasi dan menyiapkan WA", async ({ page, browser }) => {
  await page.goto("/booking?layanan=ganti-oli-filter");
  await expect(page.getByRole("heading", { name: "Booking servis" })).toBeVisible();
  await expect(page.getByRole("checkbox", { name: /Ganti oli/ })).toBeChecked();

  // Kosong → pesan di kolom yang perlu diperbaiki.
  await page.getByRole("button", { name: "Kirim booking" }).click();
  await expect(page.getByText("Isi nama minimal 2 huruf.")).toBeVisible();

  // Tanggal pertama yang masih ada slot sudah terpilih; pilih jam pertama yang tersedia.
  await page.getByRole("radiogroup", { name: "Pilih jam" }).getByText(/^(Tersedia|Sisa \d+)$/).first().click();
  await page.getByLabel("Nama").fill("Pelanggan E2E Booking");
  await page.getByLabel("Nomor HP (WhatsApp)").fill("0857-1111-2222");
  await page.getByLabel("Plat nomor").fill("ad 9876 zz");
  await page.getByRole("combobox", { name: "Generasi Sirion" }).click();
  await page.getByRole("option", { name: "Sirion 2011–2015" }).click();
  await page.getByLabel("Keluhan atau catatan").fill("Rem bunyi saat pagi");
  await page.waitForTimeout(3_100); // waktu isi minimal (anti bot)
  await page.getByRole("button", { name: "Kirim booking" }).click();

  await expect(page).toHaveURL(/\/b\/[A-Za-z0-9_-]{43}$/);
  const bookingUrl = page.url();
  const token = bookingUrl.split("/b/")[1]!;
  await expect(page.getByRole("heading", { name: /^B\d{4}-\d{4}$/ })).toBeVisible();
  const code = (await page.getByRole("heading", { name: /^B\d{4}-\d{4}$/ }).textContent())!.trim();
  await expect(page.getByText("Menunggu konfirmasi", { exact: true })).toBeVisible();
  await expect(page.getByText("AD 9876 ZZ")).toBeVisible();
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);

  const ics = await page.request.get(`/b/${token}/kalender.ics`);
  expect(ics.status()).toBe(200);
  expect(ics.headers()["content-type"]).toContain("text/calendar");
  expect(await ics.text()).toContain(`UID:${code}@gbk-garage`);

  // Tim: notifikasi masuk, lalu konfirmasi dari antrean "Menunggu konfirmasi".
  const admin = await browser.newPage();
  await login(admin, "ADMIN");
  await expect(admin).toHaveURL(/\/admin$/);
  await admin.getByRole("button", { name: /^Notifikasi/ }).click();
  await expect(admin.getByText("Booking baru").first()).toBeVisible();
  await admin.keyboard.press("Escape");

  // Booking ada di slot tanggalnya, atau di panel "Menunggu konfirmasi di tanggal lain".
  await admin.goto("/admin/booking");
  await expect(admin.getByText("Menunggu konfirmasi", { exact: true }).first()).toBeVisible();
  const row = admin.getByRole("listitem").filter({ hasText: code }).filter({ has: admin.getByRole("button", { name: "Konfirmasi" }) }).last();
  await expect(row).toContainText("Pelanggan E2E Booking");
  await row.getByRole("button", { name: "Konfirmasi" }).click();
  await expect(admin.getByText(`Booking ${code} dikonfirmasi.`)).toBeVisible();
  await admin.getByRole("button", { name: "Kirim WA" }).first().click();

  const dialog = admin.getByRole("dialog", { name: "Kirim WA konfirmasi" });
  await expect(dialog.getByText(/Halo Pelanggan, booking servis AD 9876 ZZ di GBK Garage sudah dikonfirmasi/)).toBeVisible();
  await expect(dialog.getByText(bookingUrl)).toBeVisible();
  await expect(dialog.getByText("Mode uji coba: WhatsApp tidak dibuka.")).toBeVisible();
  await dialog.getByRole("button", { name: "Tandai terkirim" }).click();
  await expect(admin.getByText("Dicatat terkirim (mode uji coba).")).toBeVisible();

  // Pelanggan melihat status terbaru.
  await page.reload();
  await expect(page.getByText("Terkonfirmasi", { exact: true })).toBeVisible();
  await admin.close();
});

test("pelanggan membatalkan booking dari link", async ({ page }) => {
  await page.goto("/booking");
  await page.getByRole("checkbox", { name: /Tune up/ }).check({ force: true });
  // Pilih tanggal terakhir yang buka supaya masih jauh dari batas pembatalan H-1.
  const dates = page.getByRole("radiogroup", { name: "Pilih tanggal" }).locator("label:not(:has(input[disabled]))");
  await dates.last().click();
  await page.getByRole("radiogroup", { name: "Pilih jam" }).getByText(/^(Tersedia|Sisa \d+)$/).first().click();
  await page.getByLabel("Nama").fill("Pembatal E2E");
  await page.getByLabel("Nomor HP (WhatsApp)").fill("0857-1111-3333");
  await page.getByLabel("Plat nomor").fill("AD 5555 QQ");
  await page.getByRole("combobox", { name: "Generasi Sirion" }).click();
  await page.getByRole("option", { name: "Belum tahu" }).click();
  await page.waitForTimeout(3_100);
  await page.getByRole("button", { name: "Kirim booking" }).click();
  await expect(page).toHaveURL(/\/b\/[A-Za-z0-9_-]{43}$/);

  await page.getByRole("button", { name: "Batalkan booking" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Ya, batalkan" }).click();
  await expect(page.getByText("Dibatalkan", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Batalkan booking" })).toHaveCount(0);
});

test("MEKANIK tidak bisa membuka daftar booking", async ({ page }) => {
  await login(page, "MEKANIK");
  await expect(page).toHaveURL(/\/admin$/);
  await expect(page.getByRole("link", { name: "Booking", exact: true })).toHaveCount(0);
  const response = await page.goto("/admin/booking");
  await expect(page.getByText("Tidak punya akses")).toBeVisible();
  const html = await response!.text();
  expect(html).not.toContain("6285711112222");
  expect(html).not.toContain("0857-1111-2222");
});

test("link booking yang salah tidak membuka apa pun", async ({ page }) => {
  const response = await page.goto("/b/token-yang-tidak-ada");
  expect(response?.status()).toBe(404);
  await expect(page.getByText("Link booking tidak berlaku")).toBeVisible();
});
