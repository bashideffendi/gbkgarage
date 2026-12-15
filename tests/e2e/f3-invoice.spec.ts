import { PrismaPg } from "@prisma/adapter-pg";
import { devices, expect, test, type Page } from "@playwright/test";
import { PrismaClient } from "../../src/generated/prisma/client";
import { login } from "./helpers";

// Kriteria F3: WO READY → nota → bukti bayar dari /s/ → verifikasi → PAID → WO DONE.
// Juga: kasir tunai dengan kembalian, harga modal tidak terlihat ADMIN, dan void hanya untuk OWNER.

test.describe.configure({ mode: "serial" });
test.setTimeout(180_000);

const run = Date.now().toString(36);
const ids = { wo: `e2e_wo_${run}`, est: `e2e_est_${run}`, veh: `e2e_veh_${run}`, cus: `e2e_cus_${run}` };
const token = `e2e${run}${"k".repeat(40)}`.slice(0, 43);
const productId = "smp_prd_air-radiator-coolant-1l";
let invoicePath = "";

function prisma() {
  return new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL_TEST! }) });
}

async function pngBuffer(page: Page): Promise<Buffer> {
  const dataUrl = await page.evaluate(() => {
    const c = document.createElement("canvas");
    c.width = 480;
    c.height = 800;
    const g = c.getContext("2d")!;
    g.fillStyle = "#e0f2fe";
    g.fillRect(0, 0, 480, 800);
    g.fillStyle = "#0b5c8a";
    g.fillRect(40, 100, 400, 80);
    return c.toDataURL("image/png");
  });
  return Buffer.from(dataUrl.split(",")[1]!, "base64");
}

test.beforeAll(async () => {
  // WO yang sudah Siap diambil: 1 jasa + 2 coolant disetujui, part sudah keluar dari stok.
  const db = prisma();
  await db.customer.create({ data: { id: ids.cus, name: "Pelanggan Nota Uji", phone: `62812${Date.now().toString().slice(-7)}`, cardToken: `e2e_card_${run}` } });
  await db.vehicle.create({ data: { id: ids.veh, customerId: ids.cus, plate: `AD${4000 + Math.floor(Math.random() * 999)}NT`, generation: "SIRION-11" } });
  await db.workOrder.create({
    data: { id: ids.wo, code: `W-E2E-${run}`.slice(0, 20), token, customerId: ids.cus, vehicleId: ids.veh, odometerIn: 88_000, complaint: "Servis berkala dan ganti coolant", status: "READY", readyAt: new Date() },
  });
  await db.estimate.create({
    data: {
      id: ids.est,
      workOrderId: ids.wo,
      round: 1,
      status: "RESPONDED",
      sentAt: new Date(),
      respondedAt: new Date(),
      respondedVia: "PORTAL",
      responderName: "Uji",
      items: {
        create: [
          { kind: "LABOR", description: "Jasa servis berkala", qty: 1, unitPrice: 150_000, priority: "RECOMMENDED", decision: "APPROVED" },
          { kind: "PART", description: "Air Radiator (Coolant) Siap Pakai, 1 Liter", qty: 2, unitPrice: 45_000, priority: "RECOMMENDED", decision: "APPROVED", productId },
        ],
      },
    },
  });
  await db.$transaction([
    db.product.update({ where: { id: productId }, data: { onHand: { decrement: 2 } } }),
    db.stockMovement.create({ data: { productId, type: "WORKORDER", qty: -2, refType: "WORKORDER", refId: ids.wo } }),
    db.stockReservation.create({ data: { productId, qty: 2, refType: "WORKORDER", refId: ids.wo, status: "COMMITTED" } }),
  ]);
  await db.$disconnect();
});

test("admin membuat dan menerbitkan nota dari WO siap diambil", async ({ page }) => {
  await login(page, "ADMIN");
  await page.goto(`/admin/wo/${ids.wo}`);
  const billing = page.getByRole("region", { name: "Tagihan" });
  await expect(billing).toBeVisible();
  await billing.getByRole("button", { name: "Buat nota" }).click();
  await expect(page).toHaveURL(/\/admin\/nota\/[^/]+$/);
  invoicePath = new URL(page.url()).pathname;
  await expect(page.getByText("Draf").first()).toBeVisible();
  await expect(page.getByLabel("Harga Jasa servis berkala")).toHaveValue("150000");
  // Harga modal tidak pernah tampil untuk ADMIN.
  await expect(page.getByText(/Modal Rp/)).toHaveCount(0);
  await expect(page.getByText(/Laba kotor/)).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Batalkan nota|Buang draf/i })).toHaveCount(0);

  await page.getByRole("button", { name: "Terbitkan nota" }).click();
  await expect(page.getByText("Belum dibayar").first()).toBeVisible();
  await expect(page.getByText("Rp240.000").first()).toBeVisible();

  // Stok tidak berubah: part sudah keluar saat READY dan jumlahnya sama.
  const db = prisma();
  const moves = await db.stockMovement.count({ where: { refId: ids.wo } });
  await db.$disconnect();
  expect(moves).toBe(1);
});

test("pelanggan mengunggah bukti transfer dari /s/ di HP", async ({ browser }) => {
  const context = await browser.newContext({ ...devices["Pixel 7"], locale: "id-ID" });
  const page = await context.newPage();
  await page.goto(`/s/${token}`);
  const section = page.getByRole("region", { name: /^Nota /i });
  await expect(section).toBeVisible();
  await expect(section.getByText("CONTOH, jangan transfer")).toBeVisible();
  await expect(section.getByText("Sisa tagihan", { exact: true })).toBeVisible();
  await section.getByLabel("Pilih foto bukti bayar").setInputFiles({ name: "bukti.png", mimeType: "image/png", buffer: await pngBuffer(page) });
  await expect(section.getByAltText("Pratinjau bukti bayar")).toBeVisible();
  await expect(section.getByText("Mengunggah…")).toHaveCount(0, { timeout: 20_000 });
  await section.getByLabel("Nama pengirim").fill("Budi Pelanggan");
  await section.getByRole("button", { name: "Kirim bukti bayar" }).click();
  await expect(page.getByText(/Bukti terkirim/).first()).toBeVisible();
  await page.reload();
  await expect(page.getByText("Menunggu diperiksa").first()).toBeVisible();
  await expect(page.getByText("Bukti bayar kamu sedang diperiksa bengkel.")).toBeVisible();
  await context.close();
});

test("admin memverifikasi bukti, nota lunas, lalu WO selesai", async ({ page }) => {
  await login(page, "ADMIN");
  await page.goto("/admin/pembayaran");
  const card = page.getByRole("listitem").filter({ hasText: "Budi Pelanggan" });
  await expect(card).toBeVisible();
  await expect(card.getByRole("button", { name: "Perbesar bukti bayar" })).toBeVisible();
  await card.getByRole("button", { name: /Terima Rp240\.000/i }).click();
  await expect(page.getByText("Tidak ada bukti yang menunggu")).toBeVisible();

  await page.goto(invoicePath);
  await expect(page.getByText("Lunas").first()).toBeVisible();

  await page.goto(`/admin/wo/${ids.wo}`);
  await page.getByRole("button", { name: "Selesai, sudah diambil" }).click();
  await expect(page.getByText("Selesai").first()).toBeVisible();

  const db = prisma();
  const [wo, cash, points] = await Promise.all([
    db.workOrder.findUniqueOrThrow({ where: { id: ids.wo }, select: { status: true } }),
    db.cashEntry.findFirst({ where: { kind: "PAYMENT", note: { startsWith: "N" }, amount: 240_000, accountId: "smp_acc_bank" } }),
    db.pointEntry.aggregate({ where: { customerId: ids.cus }, _sum: { delta: true } }),
  ]);
  await db.$disconnect();
  expect(wo.status).toBe("DONE");
  expect(cash).not.toBeNull();
  expect(points._sum.delta).toBe(24);
});

test("halaman cetak nota A5 dan 80 mm", async ({ page }) => {
  await login(page, "ADMIN");
  await page.goto(`${invoicePath}/cetak`);
  await expect(page.getByText(/^NOTA N/)).toBeVisible();
  await expect(page.getByText("Lacak servis & nota")).toBeVisible();
  await page.getByRole("link", { name: "Struk 80 mm" }).click();
  await expect(page).toHaveURL(/format=80/);
  await expect(page.getByText("Sisa tagihan")).toBeVisible();
});

test("kasir: jual coolant tunai dengan kembalian", async ({ page }) => {
  await login(page, "ADMIN");
  await page.goto("/admin/kasir");
  const search = page.getByLabel("Cari atau scan part/jasa");
  await search.fill("coolant");
  await search.press("Enter");
  await search.fill("coolant");
  await search.press("Enter");
  await expect(page.getByLabel("Jumlah Air Radiator (Coolant) Siap Pakai, 1 Liter")).toHaveValue("2");
  await page.keyboard.press("F9");
  await page.getByLabel(/Uang diterima/).fill("100000");
  await expect(page.getByText(/Kembalian/)).toContainText("Rp10.000");
  await page.keyboard.press("F12");
  await expect(page.getByText(/lunas: Rp90\.000\. Kembalian Rp10\.000/)).toBeVisible();
  await expect(page.getByText("Keranjang kosong.", { exact: false })).toBeVisible();
});

test("pemilik bisa membatalkan nota dan melihat laba kotor", async ({ page }) => {
  await login(page, "OWNER");
  await page.goto("/admin/nota");
  await page.getByRole("link", { name: /^N\d{4}-/i }).first().click();
  await expect(page.getByText(/Laba kotor/)).toBeVisible();
  await page.getByRole("button", { name: "Batalkan nota" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Alasan pembatalan").fill("Uji pembatalan e2e");
  await dialog.getByRole("button", { name: "Batalkan", exact: true }).click();
  await expect(page.getByText(/Dibatalkan .*Uji pembatalan e2e/)).toBeVisible();
});
