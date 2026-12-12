import { expect, test, type Page } from "@playwright/test";

type RoleKey = "OWNER" | "ADMIN" | "MEKANIK";

function credentials(role: RoleKey) {
  const email = process.env[`SEED_${role}_EMAIL`];
  const password = process.env[`SEED_${role}_PASSWORD`];
  if (!email || !password) throw new Error(`SEED_${role}_EMAIL / SEED_${role}_PASSWORD belum diatur.`);
  return { email, password };
}

async function login(page: Page, role: RoleKey, path = "/masuk") {
  const { email, password } = credentials(role);
  await page.goto(path);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Kata sandi").fill(password);
  await page.getByRole("button", { name: "Masuk" }).click();
}

test("tanpa login, /admin diarahkan ke halaman masuk", async ({ page }) => {
  await page.goto("/admin/audit");
  await expect(page).toHaveURL(/\/masuk\?next=%2Fadmin%2Faudit$/);
  await expect(page.getByRole("button", { name: "Masuk" })).toBeVisible();
});

test("kata sandi salah ditolak dengan pesan umum", async ({ page }) => {
  await page.goto("/masuk");
  await page.getByLabel("Email").fill(credentials("OWNER").email);
  await page.getByLabel("Kata sandi").fill("bukan-kata-sandi-yang-benar");
  await page.getByRole("button", { name: "Masuk" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Email atau kata sandi salah." })).toBeVisible();
  await expect(page).toHaveURL(/\/masuk/);
});

test("OWNER masuk, melihat banner prototipe, dan membuka audit log", async ({ page }) => {
  // `next` ke situs luar diabaikan: setelah masuk tetap ke /admin.
  await login(page, "OWNER", "/masuk?next=https://contoh.invalid/");
  await expect(page).toHaveURL(/\/admin$/);
  await expect(page.getByRole("heading", { name: "Hari Ini", exact: true })).toBeVisible();
  await expect(page.getByText("Mode prototipe.")).toBeVisible();
  await expect(page.getByText("Pelanggan", { exact: true })).toBeVisible();

  await page.getByRole("link", { name: "Audit log" }).click();
  await expect(page.getByRole("heading", { name: "Audit log" })).toBeVisible();
  await expect(page.getByRole("cell", { name: "auth.login" }).first()).toBeVisible();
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
  await page.getByRole("button", { name: /Menu akun/ }).click();
  await page.getByRole("menuitem", { name: "Keluar" }).click();
  await expect(page).toHaveURL(/\/masuk$/);
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/masuk\?next=/);
});

test("halaman publik prototipe: noindex dan bar uji coba", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText("Situs masih uji coba. Harga dan jadwal belum final.")).toBeVisible();
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  await expect(page.getByText("Nomor WhatsApp belum diatur.")).toBeVisible();
});

test("command palette terbuka dengan Ctrl+K dan membuka halaman", async ({ page }) => {
  await login(page, "OWNER");
  await expect(page.getByRole("heading", { name: "Hari Ini", exact: true })).toBeVisible();
  await page.keyboard.press("Control+K");
  const input = page.getByPlaceholder("Ketik nama halaman atau perintah…");
  await expect(input).toBeVisible();
  await input.fill("audit");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/admin\/audit$/);
  await expect(page.getByRole("heading", { name: "Audit log" })).toBeVisible();
});
