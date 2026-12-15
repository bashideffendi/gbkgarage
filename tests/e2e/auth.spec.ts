import { expect, test } from "@playwright/test";
import { credentials, login } from "./helpers";

test("tanpa login, /admin diarahkan ke halaman masuk", async ({ page }) => {
  await page.goto("/admin/audit");
  await expect(page).toHaveURL(/\/masuk\?next=%2Fadmin%2Faudit$/);
  await expect(page.getByRole("button", { name: "Masuk" })).toBeVisible();
});

test("kata sandi salah ditolak dengan pesan umum", async ({ page }) => {
  await page.goto("/masuk");
  await page.getByLabel("Username").fill(credentials("OWNER").email);
  await page.getByLabel("Kata sandi").fill("bukan-kata-sandi-yang-benar");
  await page.getByRole("button", { name: "Masuk" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Username atau kata sandi salah." })).toBeVisible();
  await expect(page).toHaveURL(/\/masuk/);
});

test("akun demo masuk pakai username admin dan kata sandi admin", async ({ page }) => {
  // Akun demo prototipe dari migrasi username_login (D117): OWNER, tanpa paksa ganti kata sandi.
  await page.goto("/masuk");
  await page.getByLabel("Username").fill("Admin");
  await page.getByLabel("Kata sandi").fill("admin");
  await page.getByRole("button", { name: "Masuk" }).click();
  await expect(page).toHaveURL(/\/admin$/);
  await expect(page.getByRole("heading", { name: "Hari Ini", exact: true })).toBeVisible();
});

test("OWNER masuk, melihat banner prototipe, dan membuka audit log", async ({ page }) => {
  // `next` ke situs luar diabaikan: setelah masuk tetap ke /admin.
  await login(page, "OWNER", "/masuk?next=https://contoh.invalid/");
  await expect(page).toHaveURL(/\/admin$/);
  await expect(page.getByRole("heading", { name: "Hari Ini", exact: true })).toBeVisible();
  await expect(page.getByText("Mode prototipe", { exact: true })).toBeVisible();
  await expect(page.getByRole("main").getByText("Pelanggan", { exact: true })).toBeVisible();

  // Audit Log tidak punya menu sendiri (D121); dibuka dari Pengaturan → Lainnya.
  await page.goto("/admin/pengaturan?t=lainnya");
  await page.getByRole("link", { name: "Buka Audit Log" }).click();
  await expect(page.getByRole("heading", { name: "Audit log" })).toBeVisible();
  await expect(page.getByText("auth.login").first()).toBeVisible();
});

for (const role of ["ADMIN", "MEKANIK"] as const) {
  test(`${role} masuk, tapi audit log ditolak di server`, async ({ page }) => {
    await login(page, role);
    await expect(page).toHaveURL(/\/admin$/);
    await expect(page.getByRole("heading", { name: "Hari Ini", exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: "Audit log" })).toHaveCount(0);

    const response = await page.goto("/admin/audit");
    expect(response?.ok()).toBe(true);
    await expect(page.getByText("Tidak punya akses")).toBeVisible();
    await expect(page.getByRole("table")).toHaveCount(0);
    const html = await response!.text();
    expect(html).not.toContain("auth.login");
  });
}

test("MEKANIK tidak melihat ringkasan pelanggan", async ({ page }) => {
  await login(page, "MEKANIK");
  await expect(page.getByRole("heading", { name: "Hari Ini", exact: true })).toBeVisible();
  await expect(page.getByText("Pelanggan", { exact: true })).toHaveCount(0);
});

test("keluar menutup sesi", async ({ page }) => {
  await login(page, "ADMIN");
  await expect(page).toHaveURL(/\/admin$/);
  await page.getByRole("button", { name: /Menu akun/i }).click();
  await page.getByRole("menuitem", { name: "Keluar" }).click();
  await expect(page).toHaveURL(/\/masuk$/);
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/masuk\?next=/);
});

test("halaman publik prototipe: noindex dan bar uji coba", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText("Situs masih uji coba. Harga dan jadwal belum final.")).toBeVisible();
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  // Lokasi: peta tersemat dan Petunjuk Arah ke Google Maps.
  await expect(page.locator('iframe[title^="Peta lokasi"]')).toHaveAttribute("src", /google\.com\/maps/);
  await expect(page.getByRole("link", { name: "Petunjuk Arah" })).toHaveAttribute("href", /maps\.app\.goo\.gl/);
});

test("command palette terbuka dengan Ctrl+K dan membuka halaman", async ({ page }) => {
  await login(page, "OWNER");
  await expect(page.getByRole("heading", { name: "Hari Ini", exact: true })).toBeVisible();
  await page.keyboard.press("Control+K");
  const input = page.getByRole("dialog", { name: "Pencarian dan perintah" }).getByRole("combobox");
  await expect(input).toBeVisible();
  await input.fill("audit");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/admin\/audit$/);
  await expect(page.getByRole("heading", { name: "Audit log" })).toBeVisible();
});
