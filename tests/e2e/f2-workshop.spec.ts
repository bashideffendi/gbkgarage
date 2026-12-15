import { devices, expect, test, type Page } from "@playwright/test";
import { login } from "./helpers";

// Kriteria F2: check-in → inspeksi berfoto dari HP → estimasi → pelanggan setuju sebagian di /s/
// → status WO dan reservasi stok benar. Field 🔒 tidak ikut terkirim ke ADMIN/MEKANIK.

test.describe.configure({ mode: "serial" });
test.setTimeout(180_000);

const plate = `AD ${1000 + Math.floor(Math.random() * 8999)} GB`;
let woUrl = "";

async function pngBuffer(page: Page): Promise<Buffer> {
  const dataUrl = await page.evaluate(() => {
    const c = document.createElement("canvas");
    c.width = 640;
    c.height = 480;
    const g = c.getContext("2d")!;
    g.fillStyle = "#b45309";
    g.fillRect(0, 0, 640, 480);
    g.fillStyle = "#fff";
    g.fillRect(120, 120, 200, 120);
    return c.toDataURL("image/png");
  });
  return Buffer.from(dataUrl.split(",")[1]!, "base64");
}

test("admin check-in walk-in dan mulai periksa", async ({ page }) => {
  await login(page, "ADMIN");
  await expect(page).toHaveURL(/\/admin$/);
  await page.goto("/admin/bengkel?checkin=1");
  const sheet = page.getByRole("dialog", { name: "Check-in mobil" });
  await sheet.getByLabel("Nama").fill("Pelanggan Uji Bengkel");
  await sheet.getByLabel("Nomor HP").fill("0812 3456 0099");
  await sheet.getByLabel("Plat").fill(plate);
  await sheet.getByLabel("Generasi").selectOption({ index: 1 });
  await sheet.getByLabel("Odometer (km)").fill("123456");
  await sheet.getByLabel("Keluhan dan pekerjaan diminta").fill("Rem bunyi saat direm dan servis berkala");
  await sheet.getByLabel("Mekanik Contoh").check();
  await sheet.getByRole("button", { name: "Buat WO" }).click();
  await expect(page).toHaveURL(/\/admin\/wo\/[^/]+$/);
  woUrl = new URL(page.url()).pathname;
  await expect(page.getByText("Antre").first()).toBeVisible();

  await page.getByRole("button", { name: "Periksa Dulu" }).click();
  await expect(page.getByText("Diperiksa").first()).toBeVisible();
  await expect(page.getByRole("region", { name: "Rem" }).or(page.getByRole("heading", { name: "Inspeksi" }))).toBeVisible();
});

test("mekanik memeriksa dari HP dengan foto dan mengusulkan pekerjaan", async ({ browser }) => {
  const context = await browser.newContext({ ...devices["Pixel 7"], locale: "id-ID" });
  const page = await context.newPage();
  await login(page, "MEKANIK");
  await expect(page).toHaveURL(/\/admin$/);
  await page.goto("/admin/mekanik");
  await page.getByRole("link", { name: new RegExp(plate.replace(/ /g, "\\s?"), "i") }).first().click();
  await expect(page).toHaveURL(/\/admin\/mekanik\/wo\//);

  const card = page.getByRole("region").filter({ has: page.getByRole("radio", { name: "Segera ditangani" }) }).last();
  await card.getByRole("radio", { name: "Segera ditangani" }).click();
  await expect(card.getByRole("radio", { name: "Segera ditangani" })).toHaveAttribute("aria-checked", "true");
  await card.getByLabel(/^Catatan /).fill("Kampas tipis, tinggal 2 mm");
  await card.getByLabel(/^Catatan /).blur();

  const buffer = await pngBuffer(page);
  await card.getByLabel("Ambil atau pilih foto").setInputFiles({ name: "rem.png", mimeType: "image/png", buffer });
  await expect(card.getByRole("img", { name: /^Foto /i })).toBeVisible({ timeout: 30_000 });
  const thumb = await card.getByRole("img", { name: /^Foto /i }).getAttribute("src");
  const photo = await page.request.get(thumb!);
  expect(photo.ok()).toBeTruthy();
  expect(["image/webp", "image/jpeg"]).toContain(photo.headers()["content-type"]);
  expect((await photo.body()).byteLength).toBeLessThanOrEqual(200 * 1024);

  await card.getByRole("button", { name: "Usulkan pekerjaan" }).click();
  await expect(page.getByText("Diusulkan ke estimasi.")).toBeVisible();

  // MEKANIK tidak menerima harga jual apa pun di payload halaman.
  const html = await (await page.request.get(page.url())).text();
  expect(html).not.toMatch(/\\?"unitPrice\\?":\d/);
  expect(html).not.toMatch(/\\?"costAvg\\?":\d/);
  await context.close();
});

test("admin melengkapi estimasi, pelanggan setuju sebagian di /s/", async ({ page, browser }) => {
  await login(page, "ADMIN");
  await expect(page).toHaveURL(/\/admin$/);
  await page.goto(woUrl);

  const draft = page.getByRole("region", { name: /Draf estimasi ronde 1/i });
  await expect(draft).toBeVisible();
  // Item usulan mekanik belum berharga.
  await draft.getByLabel("Harga satuan").first().fill("85000");
  await draft.getByLabel("Harga satuan").first().blur();
  await expect(page.getByText("Ada item belum berharga")).toBeHidden();

  // Tambah part dari katalog.
  await page.getByLabel("Cari atau tulis item").fill("Filter Oli");
  await page.getByRole("list", { name: "Saran dari katalog" }).getByRole("button", { name: /Filter Oli 15601-BZ010/ }).first().click();
  await expect(draft.getByLabel("Nama item")).toHaveCount(2);
  await page.getByRole("button", { name: "Kirim estimasi" }).click();
  await expect(page.getByText(/Estimasi ronde 1 dikirim/).first()).toBeVisible();
  await expect(page.getByText("Menunggu persetujuan").first()).toBeVisible();

  const href = await page.getByRole("link", { name: "Halaman pelanggan" }).getAttribute("href");
  expect(href).toMatch(/^\/s\/[A-Za-z0-9_-]{32,}$/);

  // Pelanggan (tanpa login) di HP.
  const customer = await browser.newContext({ ...devices["Pixel 7"], locale: "id-ID" });
  const cp = await customer.newPage();
  await cp.goto(href!);
  await expect(cp.getByRole("heading", { level: 1, name: "Menunggu persetujuanmu" })).toBeVisible();
  await expect(cp.getByText("Kampas tipis, tinggal 2 mm", { exact: true })).toBeVisible();
  await expect(cp.getByRole("button", { name: /Perbesar foto 1/i })).toBeVisible();
  // Default: item "Segera" tercentang. Setujui hanya Filter Oli (sebagian): hapus centang jasa, centang filter.
  const urgentBox = cp.getByRole("checkbox").first();
  await urgentBox.uncheck();
  await cp.getByRole("checkbox", { name: /Filter Oli 15601-BZ010/ }).check();
  await cp.getByRole("button", { name: "Kirim jawaban" }).click();
  const dialog = cp.getByRole("dialog");
  await expect(dialog).toContainText("Setujui 1 pekerjaan senilai");
  await dialog.getByLabel("Nama kamu").fill("Budi Uji");
  await dialog.getByRole("button", { name: "Ya, setujui" }).click();
  await expect(cp.getByRole("heading", { name: "Pekerjaan yang kamu setujui" })).toBeVisible();
  await expect(cp.getByRole("heading", { level: 1, name: "Sedang dikerjakan" })).toBeVisible();
  await customer.close();

  // Admin: status Dikerjakan, filter oli dipesan (reservasi aktif).
  await page.reload();
  await expect(page.getByText("Dikerjakan").first()).toBeVisible();
  const parts = page.getByRole("region", { name: "Part dipesan" }).or(page.locator("section[aria-labelledby=part]"));
  await expect(parts).toContainText("Filter Oli");
  await expect(parts).toContainText("Dipesan");
  await expect(page.getByRole("region", { name: /Estimasi ronde 1/i })).toContainText("Ditolak");
});

test("mekanik mengambil part: hanya yang disetujui", async ({ browser }) => {
  const context = await browser.newContext({ ...devices["Pixel 7"], locale: "id-ID" });
  const page = await context.newPage();
  await login(page, "MEKANIK");
  await expect(page).toHaveURL(/\/admin$/);
  await page.goto(woUrl.replace("/admin/wo/", "/admin/mekanik/wo/"));
  await page.getByRole("button", { name: "Ambil part" }).click();
  const sheet = page.getByRole("dialog", { name: "Ambil part" });
  await sheet.getByLabel("Kode part").fill("REM-KMP-DPN");
  await sheet.getByRole("button", { name: "Catat" }).click();
  await expect(sheet.getByRole("status")).toContainText("belum ada di estimasi yang disetujui");
  await sheet.getByLabel("Kode part").fill("FLT-OLI-01");
  await sheet.getByRole("button", { name: "Catat" }).click();
  await expect(sheet.getByRole("status")).toContainText("Filter Oli 15601-BZ010 dicatat diambil");
  await context.close();
});

test("harga modal tidak terkirim ke ADMIN, tetap ada untuk OWNER", async ({ browser }) => {
  for (const [role, visible] of [
    ["ADMIN", false],
    ["OWNER", true],
  ] as const) {
    const context = await browser.newContext();
    const page = await context.newPage();
    await login(page, role);
    await expect(page).toHaveURL(/\/admin$/);
    const html = await (await page.request.get("/admin/katalog?tab=produk")).text();
    expect(/\\?"costAvg\\?":\d/.test(html)).toBe(visible);
    await context.close();
  }
});

test("alur ringkas bengkel rumahan: Antre → Dikerjakan → Siap Diambil tanpa inspeksi (D121)", async ({ page }) => {
  await login(page, "OWNER");
  await expect(page).toHaveURL(/\/admin$/);
  await page.goto("/admin/bengkel?checkin=1");
  const sheet = page.getByRole("dialog", { name: "Check-in mobil" });
  await sheet.getByLabel("Nama").fill("Pelanggan Alur Ringkas");
  await sheet.getByLabel("Nomor HP").fill("0812 3456 0098");
  await sheet.getByLabel("Plat").fill(`AD ${1000 + Math.floor(Math.random() * 8999)} GR`);
  await sheet.getByLabel("Generasi").selectOption({ index: 1 });
  await sheet.getByLabel("Odometer (km)").fill("54321");
  await sheet.getByLabel("Keluhan dan pekerjaan diminta").fill("Ganti oli mesin");
  await sheet.getByRole("button", { name: "Buat WO" }).click();
  await expect(page).toHaveURL(/\/admin\/wo\/[^/]+$/);

  await page.getByRole("button", { name: "Mulai Kerja" }).click();
  await expect(page.getByRole("button", { name: "Selesai, Siap Diambil" })).toBeVisible();
  await page.getByRole("button", { name: "Selesai, Siap Diambil" }).click();
  await expect(page.getByText("Siap diambil").first()).toBeVisible();

  // Papan bengkel hanya tiga kolom.
  await page.goto("/admin/bengkel");
  for (const name of [/^Antre, \d+ WO$/, /^Dikerjakan, \d+ WO$/, /^Siap Diambil, \d+ WO$/]) {
    await expect(page.getByRole("region", { name })).toBeVisible();
  }
  await expect(page.getByRole("region", { name: /^Cek akhir/ })).toHaveCount(0);
});
