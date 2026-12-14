import { expect, test } from "@playwright/test";
import { login } from "./helpers";

// Kriteria F5 (SPEC 14): ADMIN tidak bisa membuka rute maupun API keuangan; OWNER mencatat pengeluaran,
// membatalkannya, mentransfer antar akun, dan mengekspor CSV.

test.describe.configure({ mode: "serial" });
test.setTimeout(120_000);

const note = `e2e-${Date.now().toString(36)}`;

test("ADMIN ditolak di rute & API keuangan, tapi bisa membuka analitik operasional", async ({ page }) => {
  await login(page, "ADMIN");
  await page.goto("/admin/keuangan");
  await expect(page.getByText("Laporan keuangan hanya untuk Pemilik.")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Laba rugi" })).toHaveCount(0);
  for (const laporan of ["laba-rugi", "arus-kas", "piutang", "pengeluaran"]) {
    const res = await page.request.get(`/api/export/${laporan}`);
    expect(res.status(), laporan).toBe(403);
    expect(await res.text()).not.toContain("Pendapatan");
  }
  await page.goto("/admin/analitik?t=keuangan");
  await expect(page.getByRole("heading", { name: "Analitik" })).toBeVisible();
  await expect(page.getByText("Unit masuk per bulan")).toBeVisible();
  // Tab keuangan tidak ada dan isinya tidak ikut terkirim.
  await expect(page.getByRole("link", { name: "Keuangan" })).toHaveCount(0);
  await expect(page.getByText("Margin per kategori part")).toHaveCount(0);
  const html = await (await page.request.get("/admin/analitik?t=keuangan")).text();
  expect(html).not.toContain("Laba bersih");
  // Menu keuangan tidak tampil di sidebar ADMIN.
  await page.goto("/admin");
  await expect(page.getByRole("link", { name: "Keuangan", exact: true })).toHaveCount(0);
});

test("tanpa login, API ekspor menolak", async ({ request }) => {
  const res = await request.get("/api/export/laba-rugi");
  expect(res.status()).toBe(401);
});

test("OWNER: laba rugi, pengeluaran → batal, transfer, ekspor CSV", async ({ page }) => {
  await login(page, "OWNER");
  await expect(page.getByText("Omzet hari ini")).toBeVisible();
  await page.goto("/admin/keuangan?p=12-bulan");
  await expect(page.getByRole("heading", { name: /Laba rugi/i })).toBeVisible();
  await expect(page.getByText("Laba bersih").first()).toBeVisible();

  // Pengeluaran
  await page.goto("/admin/keuangan?t=pengeluaran");
  await page.getByRole("button", { name: "Catat pengeluaran" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Jumlah").fill("123456");
  await expect(dialog.getByText("Rp123.456")).toBeVisible();
  await dialog.getByLabel("Catatan").fill(note);
  await dialog.getByRole("button", { name: "Simpan" }).click();
  await expect(page.getByText("Pengeluaran dicatat.")).toBeVisible();
  const row = page.getByRole("listitem").filter({ hasText: note });
  await expect(row).toContainText("Rp123.456");

  // Batalkan
  await row.getByRole("button", { name: /Batalkan/i }).click();
  await page.getByRole("dialog").getByLabel("Alasan").fill("salah input e2e");
  await page.getByRole("dialog").getByRole("button", { name: "Batalkan pengeluaran" }).click();
  await expect(page.getByText("Pengeluaran dibatalkan.")).toBeVisible();
  await expect(page.getByRole("listitem").filter({ hasText: note })).toContainText("Dibatalkan: salah input e2e");

  // Transfer kas → bank, saldo kedua akun berubah.
  await page.goto("/admin/keuangan?t=akun");
  const balance = async (name: string) => {
    const text = await page.getByRole("listitem").filter({ has: page.getByText(name, { exact: true }) }).locator("p.text-xl").innerText();
    return Number(text.replace(/[^\d-]/g, ""));
  };
  const kasBefore = await balance("Kas Tunai");
  const bankBefore = await balance("Bank Contoh");
  await page.getByRole("button", { name: "Transfer" }).click();
  const trf = page.getByRole("dialog");
  await trf.getByLabel("Dari").selectOption({ label: "Kas Tunai" });
  await trf.getByLabel("Ke").selectOption({ label: "Bank Contoh" });
  await trf.getByLabel("Jumlah").fill("50000");
  await trf.getByRole("button", { name: "Transfer" }).click();
  await expect(page.getByText("Transfer dicatat.")).toBeVisible();
  await expect.poll(() => balance("Kas Tunai")).toBe(kasBefore - 50_000);
  expect(await balance("Bank Contoh")).toBe(bankBefore + 50_000);

  // Ekspor CSV
  const csv = await page.request.get("/api/export/pengeluaran?p=bulan-ini");
  expect(csv.status()).toBe(200);
  expect(csv.headers()["content-type"]).toContain("text/csv");
  const body = await csv.text();
  expect(body).toContain(note);
  expect(body).toContain("123456");
  const pl = await page.request.get("/api/export/laba-rugi?p=12-bulan");
  expect(await pl.text()).toContain("Laba bersih");

  // Analitik keuangan tampil untuk OWNER
  await page.goto("/admin/analitik?t=keuangan");
  await expect(page.getByText("Margin per kategori part")).toBeVisible();
  await expect(page.getByText("Stok lambat").first()).toBeVisible();
});
