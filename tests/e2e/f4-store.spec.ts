import { PrismaPg } from "@prisma/adapter-pg";
import { devices, expect, test, type Page } from "@playwright/test";
import { E2E_CRON_SECRET } from "../../playwright.config";
import { PrismaClient } from "../../src/generated/prisma/client";
import { login } from "./helpers";

// Kriteria F4 (SPEC 14):
// - checkout → cek ongkir → bukti bayar → verifikasi → kirim dengan resi;
// - checkout → kedaluwarsa melepas stok;
// - pembelian memperbarui stok & harga modal (OWNER), opname: ADMIN menghitung, OWNER menyetujui.

test.describe.configure({ mode: "serial" });
test.setTimeout(180_000);

const run = Date.now().toString(36);
const product = { id: `e2e_prd_${run}`, sku: `E2E-${run}`.toUpperCase(), slug: `e2e-part-${run}`, name: `Part uji toko ${run}`, barcode: `899${Date.now().toString().slice(-10)}` };
const START = 6;
let orderPath = "";
let expiringOrderToken = "";

function prisma() {
  return new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL_TEST! }) });
}

async function pngBuffer(page: Page): Promise<Buffer> {
  const dataUrl = await page.evaluate(() => {
    const c = document.createElement("canvas");
    c.width = 480;
    c.height = 800;
    const g = c.getContext("2d")!;
    g.fillStyle = "#f1f5f9";
    g.fillRect(0, 0, 480, 800);
    g.fillStyle = "#0b5c8a";
    g.fillRect(40, 120, 400, 90);
    return c.toDataURL("image/png");
  });
  return Buffer.from(dataUrl.split(",")[1]!, "base64");
}

async function fillCart(page: Page, qty: number) {
  await page.goto("/toko");
  await page.evaluate(([id, q]) => window.localStorage.setItem("gbk.cart.v1", JSON.stringify([{ productId: id, qty: q }])), [product.id, qty] as const);
}

async function onHand() {
  const db = prisma();
  const p = await db.product.findUniqueOrThrow({ where: { id: product.id }, select: { onHand: true, costAvg: true } });
  await db.$disconnect();
  return p;
}

test.beforeAll(async () => {
  const db = prisma();
  await db.product.create({
    data: { ...product, categoryId: "smp_cat_filter", price: 40_000, costAvg: 25_000, onHand: START, minStock: 2, weightGram: 700, compatibleGenerations: [] },
  });
  await db.stockMovement.create({ data: { productId: product.id, type: "ADJUSTMENT", qty: START, unitCost: 25_000, note: "stok awal e2e" } });
  // Opname lain dari run sebelumnya jangan menghalangi.
  await db.stockOpname.updateMany({ where: { status: { in: ["OPEN", "SUBMITTED"] } }, data: { status: "CANCELLED" } });
  await db.$disconnect();
});

test("pelanggan checkout kirim, cek ongkir, lalu unggah bukti bayar dari HP", async ({ browser }) => {
  const context = await browser.newContext({ ...devices["Pixel 7"], locale: "id-ID", timezoneId: "Asia/Jakarta" });
  const page = await context.newPage();
  await fillCart(page, 2);
  await page.goto("/checkout");
  await page.getByLabel("Nama").fill("Pembeli Kirim E2E");
  await page.getByLabel("Nomor HP (WhatsApp)").fill("0812-0000-4444");
  await page.getByText("Kirim ke alamat").click();
  await page.getByLabel("Alamat lengkap").fill("Jl. Uji Coba No. 4, RT 1 RW 2, Kelurahan Contoh");
  await page.getByLabel("Kecamatan, kota/kabupaten").fill("Laweyan, Surakarta");
  await page.getByRole("button", { name: "Cek ongkir" }).click();
  const options = page.getByRole("radiogroup", { name: "Pilihan kurir" });
  await expect(options).toBeVisible();
  await options.getByText("Pos Reguler").click();
  await expect(page.getByText("Total bayar")).toBeVisible();
  await page.waitForTimeout(3_100);
  await page.getByRole("button", { name: "Buat pesanan" }).click();

  await expect(page).toHaveURL(/\/o\/[A-Za-z0-9_-]{43}$/);
  orderPath = new URL(page.url()).pathname;
  await expect(page.getByText("Menunggu pembayaran", { exact: true })).toBeVisible();
  await expect(page.getByText(/Kurir: POS POS REGULER/i)).toBeVisible();

  // Stok ditahan, belum keluar.
  expect((await onHand()).onHand).toBe(START);

  await page.getByLabel("Pilih foto bukti bayar").setInputFiles({ name: "bukti.png", mimeType: "image/png", buffer: await pngBuffer(page) });
  await expect(page.getByAltText("Pratinjau bukti bayar")).toBeVisible();
  await expect(page.getByText("Mengunggah…")).toHaveCount(0, { timeout: 20_000 });
  await page.getByLabel("Nama pengirim").fill("Pembeli Kirim");
  await page.getByRole("button", { name: "Kirim bukti bayar" }).click();
  await expect(page.getByText(/Bukti terkirim/).first()).toBeVisible();
  await page.reload();
  await expect(page.getByText("Bukti bayar sedang diperiksa")).toBeVisible();
  await context.close();
});

test("admin memverifikasi bukti dari halaman pesanan lalu mengirim dengan resi", async ({ page }) => {
  await login(page, "ADMIN");
  await page.goto("/admin/pesanan");
  const row = page.getByRole("row").filter({ hasText: "Pembeli Kirim E2E" }).first();
  await expect(row.getByText("Bukti bayar diperiksa")).toBeVisible();
  await row.getByRole("link").click();
  await expect(page.getByRole("heading", { name: "Bukti bayar menunggu diperiksa" })).toBeVisible();
  await page.getByRole("button", { name: /^Terima Rp/i }).click();
  await expect(page.getByText("Dikemas").first()).toBeVisible();
  expect((await onHand()).onHand).toBe(START - 2);

  await page.getByRole("button", { name: "Tandai dikirim" }).click();
  await page.getByLabel("Nomor resi").fill("ab 1 2");
  await page.getByRole("button", { name: "Simpan resi" }).click();
  await expect(page.getByText("Nomor resi minimal 5 karakter.")).toBeVisible();
  await page.getByLabel("Nomor resi").fill("jp1234 567 890");
  await page.getByRole("button", { name: "Simpan resi" }).click();
  await expect(page.getByText("Dikirim").first()).toBeVisible();
  await expect(page.getByText("JP1234567890")).toBeVisible();
  await expect(page.getByRole("button", { name: "WA resi" })).toBeVisible();

  await page.goto(orderPath);
  await expect(page.getByText("JP1234567890")).toBeVisible();
});

test("pesanan yang tidak dibayar kedaluwarsa dan stoknya dilepas", async ({ page, request }) => {
  await fillCart(page, 3);
  await page.goto("/checkout");
  await page.getByLabel("Nama").fill("Pembeli Lupa Bayar");
  await page.getByLabel("Nomor HP (WhatsApp)").fill("0812-0000-5555");
  await page.waitForTimeout(3_100);
  await page.getByRole("button", { name: "Buat pesanan" }).click();
  await expect(page).toHaveURL(/\/o\/[A-Za-z0-9_-]{43}$/);
  expiringOrderToken = new URL(page.url()).pathname.split("/").pop()!;

  // Toko menganggap 3 unit ditahan: sisa tersedia = 4 − 3 = 1 → "Stok terbatas".
  const db = prisma();
  const order = await db.order.findUniqueOrThrow({ where: { token: expiringOrderToken }, select: { id: true, invoiceId: true } });
  expect(await db.stockReservation.count({ where: { refType: "ORDER", refId: order.id, status: "ACTIVE" } })).toBe(1);

  // Batas bayar lewat, lalu cron harian berjalan (run hari ini dihapus supaya bisa dipanggil ulang di test).
  await db.order.update({ where: { id: order.id }, data: { expiresAt: new Date(Date.now() - 60_000) } });
  await db.stockReservation.updateMany({ where: { refType: "ORDER", refId: order.id }, data: { expiresAt: new Date(Date.now() - 60_000) } });
  await db.cronRun.deleteMany({ where: { job: "daily" } });
  const res = await request.post("/api/cron/daily", { headers: { "x-cron-secret": E2E_CRON_SECRET } });
  expect(res.status()).toBe(200);
  expect((await res.json()).result.expiredOrders).toBeGreaterThanOrEqual(1);

  const after = await db.order.findUniqueOrThrow({ where: { id: order.id }, select: { status: true, closedAt: true, invoice: { select: { status: true } } } });
  expect(after.status).toBe("EXPIRED");
  expect(after.closedAt).not.toBeNull();
  expect(after.invoice?.status).toBe("VOID");
  expect(await db.stockReservation.count({ where: { refType: "ORDER", refId: order.id, status: "ACTIVE" } })).toBe(0);
  await db.$disconnect();

  await page.reload();
  await expect(page.getByText("Batas waktu bayar sudah lewat")).toBeVisible();
  // Stok fisik tidak berubah, dan bisa dipesan penuh lagi.
  expect((await onHand()).onHand).toBe(START - 2);
});

test("ADMIN tidak bisa membuka pembelian; OWNER mencatat pembelian dan harga modal dihitung ulang", async ({ page }) => {
  await login(page, "ADMIN");
  await page.goto("/admin/pembelian");
  await expect(page.getByText("Pembelian stok hanya untuk Pemilik.")).toBeVisible();
  await page.context().clearCookies();

  await login(page, "OWNER");
  await page.goto("/admin/pembelian/baru");
  await page.getByLabel("Cari part").fill(product.sku);
  await page.getByRole("option", { name: new RegExp(product.name) }).click();
  await page.getByLabel(`Jumlah ${product.name}`).fill("4");
  await page.getByLabel(`Harga beli ${product.name}`).fill("31000");
  await page.getByRole("button", { name: "Simpan pembelian" }).click();
  await expect(page).toHaveURL(/\/admin\/pembelian\/[a-z0-9]+$/);
  await expect(page.getByText("Lunas")).toBeVisible();
  // (4 × 25.000 + 4 × 31.000) / 8 = 28.000
  expect(await onHand()).toEqual({ onHand: START - 2 + 4, costAvg: 28_000 });
});

test("opname: ADMIN menghitung tanpa melihat stok sistem, OWNER menyetujui selisih", async ({ page }) => {
  await login(page, "ADMIN");
  await page.goto("/admin/stok?t=opname");
  await page.getByRole("button", { name: "Mulai opname" }).click();
  await expect(page).toHaveURL(/\/admin\/stok\/opname\//);
  const opnamePath = new URL(page.url()).pathname;
  await expect(page.getByText("Stok sistem sengaja tidak ditampilkan")).toBeVisible();
  await page.getByLabel("Cari part").fill(product.sku);
  await page.getByRole("button", { name: new RegExp(product.name) }).click();
  await page.getByLabel("Jumlah fisik").fill("7");
  await page.getByRole("button", { name: "Simpan" }).click();
  await expect(page.getByRole("button", { name: new RegExp(product.name) })).toHaveCount(0); // pindah dari "Belum dihitung"
  await page.getByRole("button", { name: "Ajukan hasil hitung" }).click();
  await expect(page.getByText("Menunggu persetujuan").first()).toBeVisible();
  await page.context().clearCookies();

  await login(page, "OWNER");
  await page.goto(opnamePath);
  await expect(page.getByRole("heading", { name: "Selisih (1)" })).toBeVisible();
  await page.getByRole("button", { name: "Setujui 1 selisih" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Setujui" }).click();
  await expect(page.getByText("Disetujui").first()).toBeVisible();
  expect((await onHand()).onHand).toBe(7);
});
