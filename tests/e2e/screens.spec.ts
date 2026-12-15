import { PrismaPg } from "@prisma/adapter-pg";
import { devices, expect, test } from "@playwright/test";
import { docPeriod } from "../../src/lib/doc-number";
import { PrismaClient } from "../../src/generated/prisma/client";
import { login } from "./helpers";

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
    test.setTimeout(120_000);
    await page.setViewportSize({ width: size.width, height: size.height });
    const shot = (label: string) => page.screenshot({ path: `test-results/screens/${size.name}-${label}.png`, fullPage: true });

    await page.goto("/");
    // Tanpa scroll horizontal (SPEC 11.8).
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(size.width);
    await shot("publik-beranda");

    for (const [path, label] of [
      ["/layanan", "publik-layanan"],
      ["/kontak", "publik-kontak"],
      ["/ketentuan", "publik-ketentuan"],
    ] as const) {
      await page.goto(path);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(size.width);
      await shot(label);
    }

    await page.goto("/booking?layanan=servis-berkala");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(size.width);
    await shot("publik-booking");

    // Booking contoh untuk halaman /b/ dan dashboard booking.
    await page.getByRole("radiogroup", { name: "Pilih jam" }).getByText(/^(Tersedia|Sisa \d+)$/).first().click();
    await page.getByLabel("Nama").fill("Budi Santoso");
    await page.getByLabel("Nomor HP (WhatsApp)").fill(`0857-2222-${size.width}`);
    await page.getByLabel("Plat nomor").fill(`AD ${size.width} SC`);
    await page.getByLabel("Generasi Sirion").selectOption({ label: "Sirion 2011–2017" });
    await page.getByLabel("Keluhan atau catatan").fill("AC kurang dingin, bunyi di kaki-kaki depan");
    await page.waitForTimeout(3_100);
    await page.getByRole("button", { name: "Kirim booking" }).click();
    await expect(page).toHaveURL(/\/b\//);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(size.width);
    await shot("portal-booking");

    await page.goto("/masuk");
    await shot("masuk");

    await page.getByLabel("Email").fill(process.env.SEED_OWNER_EMAIL ?? "");
    await page.getByLabel("Kata sandi").fill(process.env.SEED_OWNER_PASSWORD ?? "");
    await page.getByRole("button", { name: "Masuk" }).click();
    await expect(page.getByRole("heading", { name: "Hari Ini", exact: true })).toBeVisible();
    await shot("admin-hari-ini-terang");

    await page.goto("/admin/booking");
    await expect(page.getByRole("heading", { name: "Booking", exact: true })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(size.width);
    await shot("admin-booking-hari");
    await page.getByRole("link", { name: "Minggu" }).click();
    await expect(page).toHaveURL(/tampilan=minggu/);
    await shot("admin-booking-minggu");
    await page.goto("/admin/booking?baru=1");
    await expect(page.getByRole("dialog", { name: "Booking baru" })).toBeVisible();
    await page.waitForTimeout(400);
    await page.screenshot({ path: `test-results/screens/${size.name}-admin-booking-baru.png` });

    await page.evaluate(() => localStorage.setItem("theme", "dark"));
    await page.reload();
    await expect(page.locator("html.dark")).toHaveCount(1);
    await shot("admin-hari-ini-gelap");

    await page.goto("/admin/booking");
    await shot("admin-booking-gelap");

    await page.goto("/admin/notifikasi");
    await expect(page.getByRole("heading", { name: "Notifikasi", exact: true })).toBeVisible();
    await shot("admin-notifikasi-gelap");

    await page.goto("/admin/audit");
    await expect(page.getByRole("heading", { name: "Audit log" })).toBeVisible();
    await shot("admin-audit-gelap");

    await page.keyboard.press("Control+K");
    await expect(page.getByRole("dialog", { name: "Pencarian dan perintah" }).getByRole("combobox")).toBeVisible();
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

// F2: layar bengkel. Memakai WO yang dibuat f2-workshop.spec.ts (berjalan lebih dulu).
for (const size of SIZES) {
  test(`screenshot bengkel ${size.name}px`, async ({ page, browser }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width: size.width, height: size.height });
    const shot = (label: string, p = page) => p.screenshot({ path: `test-results/screens/${size.name}-${label}.png`, fullPage: true });
    const noHScroll = async (p = page) => expect(await p.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(size.width);

    await login(page, "ADMIN");
    await expect(page).toHaveURL(/\/admin$/);
    await shot("admin-hari-ini-bengkel");
    await page.goto("/admin/bengkel");
    await expect(page.getByRole("heading", { name: "Bengkel", exact: true })).toBeVisible();
    await shot("admin-bengkel");

    await page.keyboard.press("Control+K");
    await page.getByRole("dialog", { name: "Pencarian dan perintah" }).getByRole("combobox").fill(`W${docPeriod(new Date())}-0001`);
    await page.getByRole("option", { name: /^Buka W/i }).click();
    await expect(page).toHaveURL(/\/admin\/wo\//);
    const woPath = new URL(page.url()).pathname;
    await expect(page.getByRole("heading", { name: "Inspeksi" })).toBeVisible();
    await noHScroll();
    await shot("admin-wo-detail");
    const href = await page.getByRole("link", { name: "Halaman pelanggan" }).getAttribute("href");

    await page.goto(`${woPath}/kartu`);
    await shot("admin-wo-kartu");

    await page.goto("/admin/katalog?tab=produk");
    await noHScroll();
    await shot("admin-katalog-produk");
    await page.goto("/admin/katalog");
    await shot("admin-katalog-jasa");

    await page.evaluate(() => localStorage.setItem("theme", "dark"));
    await page.goto("/admin/bengkel");
    await expect(page.locator("html.dark")).toHaveCount(1);
    await shot("admin-bengkel-gelap");
    await page.goto(woPath);
    await shot("admin-wo-detail-gelap");

    // Pelanggan dan mekanik di HP (dan desktop untuk perbandingan).
    const ctx = await browser.newContext(size.width < 768 ? { ...devices["Pixel 7"], viewport: { width: 360, height: 800 } } : { viewport: { width: size.width, height: size.height } });
    const cp = await ctx.newPage();
    await cp.goto(href!);
    await expect(cp.getByRole("heading", { level: 1 })).toBeVisible();
    await noHScroll(cp);
    await shot("portal-servis", cp);
    await cp.goto("/s/token-yang-salah-sama-sekali-tidak-berlaku-123456");
    await shot("portal-servis-tidak-berlaku", cp);

    const mp = await ctx.newPage();
    await login(mp, "MEKANIK");
    await expect(mp).toHaveURL(/\/admin$/);
    await mp.goto("/admin/mekanik");
    await noHScroll(mp);
    await shot("mekanik-tugas", mp);
    await mp.goto(woPath.replace("/admin/wo/", "/admin/mekanik/wo/"));
    await noHScroll(mp);
    await shot("mekanik-wo", mp);
    await ctx.close();
  });
}

// F3: nota, kasir, pembayaran, cetak, dan cara bayar di /s/. Nota belum lunas dibuat langsung di DB.
for (const size of SIZES) {
  test(`screenshot nota ${size.name}px`, async ({ page, browser }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width: size.width, height: size.height });
    const shot = (label: string, p = page) => p.screenshot({ path: `test-results/screens/${size.name}-${label}.png`, fullPage: true });
    const noHScroll = async (p = page) => expect(await p.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(size.width);

    const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL_TEST! }) });
    const run = `${size.name}_${Date.now().toString(36)}`;
    const token = `scr${run}${"q".repeat(40)}`.slice(0, 43);
    const customer = await db.customer.create({ data: { name: "Rina Screenshot", phone: `62813${Date.now().toString().slice(-7)}`, cardToken: `scr_card_${run}` } });
    const vehicle = await db.vehicle.create({ data: { customerId: customer.id, plate: `AD${1000 + (Date.now() % 8999)}RS`, generation: "SIRION-11" } });
    const wo = await db.workOrder.create({
      data: { code: `W-SCR-${run}`.slice(0, 20), token, customerId: customer.id, vehicleId: vehicle.id, odometerIn: 120_500, complaint: "Servis berkala", status: "READY", readyAt: new Date() },
    });
    const invoice = await db.invoice.create({
      data: {
        code: `N-SCR-${run}`.slice(0, 20),
        source: "WORKORDER",
        workOrderId: wo.id,
        customerId: customer.id,
        status: "PARTIAL",
        subtotal: 535_000,
        discount: 35_000,
        total: 500_000,
        paidTotal: 200_000,
        issuedAt: new Date(),
        items: {
          create: [
            { kind: "LABOR", description: "Servis berkala 40.000 km", qty: 1, unitPrice: 250_000, sortOrder: 0, unitCostSnapshot: 0 },
            { kind: "PART", description: "Oli Mesin 0W-20 Full Sintetis, 1 Liter", qty: 3, unitPrice: 95_000, sortOrder: 1, unitCostSnapshot: 72_000 },
          ],
        },
        payments: { create: [{ method: "CASH", amount: 200_000, status: "ACCEPTED", submittedBy: "STAFF", accountId: "smp_acc_kas" }] },
      },
    });
    await db.$disconnect();

    await login(page, "ADMIN");
    await expect(page).toHaveURL(/\/admin$/);
    await page.goto("/admin/nota");
    await expect(page.getByRole("heading", { name: "Nota", exact: true })).toBeVisible();
    await noHScroll();
    await shot("admin-nota");
    await page.goto(`/admin/nota/${invoice.id}`);
    await noHScroll();
    await shot("admin-nota-detail");
    await page.goto(`/admin/wo/${wo.id}`);
    await shot("admin-wo-tagihan");
    await page.goto(`/admin/nota/${invoice.id}/cetak`);
    await shot("admin-nota-cetak-a5");
    await page.goto(`/admin/nota/${invoice.id}/cetak?format=80`);
    await shot("admin-nota-cetak-80");
    await page.goto("/admin/pembayaran");
    await shot("admin-pembayaran");
    await page.goto("/admin/kasir");
    const search = page.getByLabel("Cari atau scan part/jasa");
    await search.fill("oli");
    await search.press("Enter");
    await search.fill("kampas");
    await shot("admin-kasir");
    await page.evaluate(() => localStorage.setItem("theme", "dark"));
    await page.goto(`/admin/nota/${invoice.id}`);
    await expect(page.locator("html.dark")).toHaveCount(1);
    await shot("admin-nota-detail-gelap");

    const ctx = await browser.newContext(size.width < 768 ? { ...devices["Pixel 7"], viewport: { width: 360, height: 800 } } : { viewport: { width: size.width, height: size.height } });
    const cp = await ctx.newPage();
    await cp.goto(`/s/${token}`);
    await expect(cp.getByRole("region", { name: /^Nota /i })).toBeVisible();
    await noHScroll(cp);
    await shot("portal-servis-bayar", cp);
    await cp.goto(`/s/${token}/nota?format=80`);
    await shot("portal-nota-80", cp);
    await ctx.close();
  });
}

// F4: checkout dengan cek ongkir, /o/, admin pesanan, stok, pembelian, opname.
for (const size of SIZES) {
  test(`screenshot toko ${size.name}px`, async ({ page, browser }) => {
    test.setTimeout(150_000);
    await page.setViewportSize({ width: size.width, height: size.height });
    const shot = (label: string, p = page) => p.screenshot({ path: `test-results/screens/${size.name}-${label}.png`, fullPage: true });
    const noHScroll = async (p = page) => expect(await p.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(size.width);

    const ctx = await browser.newContext(size.width < 768 ? { ...devices["Pixel 7"], viewport: { width: 360, height: 800 } } : { viewport: { width: size.width, height: size.height } });
    const cp = await ctx.newPage();
    await cp.goto("/toko");
    await cp.evaluate(() =>
      localStorage.setItem(
        "gbk.cart.v1",
        JSON.stringify([
          { productId: "smp_prd_filter-oli", qty: 1 },
          { productId: "smp_prd_oli-mesin-0w20-1l", qty: 3 },
        ]),
      ),
    );
    await cp.goto("/checkout");
    await cp.getByLabel("Nama").fill("Dewi Screenshot");
    await cp.getByLabel("Nomor HP (WhatsApp)").fill("0813-1111-2222");
    await cp.getByText("Kirim ke alamat").click();
    await cp.getByLabel("Alamat lengkap").fill("Jl. Slamet Riyadi No. 10, RT 2 RW 3, Kelurahan Penumping");
    await cp.getByLabel("Kecamatan, kota/kabupaten").fill("Laweyan, Surakarta");
    await cp.getByLabel("Kode pos").fill("57141");
    await cp.getByRole("button", { name: "Cek ongkir" }).click();
    await expect(cp.getByRole("radiogroup", { name: "Pilihan kurir" })).toBeVisible();
    await noHScroll(cp);
    await shot("publik-checkout-ongkir", cp);
    await cp.waitForTimeout(3_100);
    await cp.getByRole("button", { name: "Buat pesanan" }).click();
    await expect(cp).toHaveURL(/\/o\//);
    await noHScroll(cp);
    await shot("portal-pesanan-bayar", cp);
    const orderToken = new URL(cp.url()).pathname.split("/").pop()!;
    await ctx.close();

    const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL_TEST! }) });
    const order = await db.order.findUniqueOrThrow({ where: { token: orderToken }, select: { id: true } });
    await db.stockOpname.updateMany({ where: { status: { in: ["OPEN", "SUBMITTED"] } }, data: { status: "CANCELLED" } });
    await db.$disconnect();

    await login(page, "ADMIN");
    await page.goto("/admin/pesanan?f=semua");
    await noHScroll();
    await shot("admin-pesanan");
    await page.goto(`/admin/pesanan/${order.id}`);
    await noHScroll();
    await shot("admin-pesanan-detail");
    await page.goto("/admin/stok");
    await noHScroll();
    await shot("admin-stok");
    await page.goto("/admin/stok?t=mutasi");
    await shot("admin-stok-mutasi");
    await page.goto("/admin/stok?t=opname");
    await page.getByRole("button", { name: "Mulai opname" }).click();
    await expect(page).toHaveURL(/\/admin\/stok\/opname\//);
    await noHScroll();
    await shot("admin-opname");
    await page.getByRole("button", { name: /Filter Oli/ }).first().click();
    await shot("admin-opname-hitung");
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "Batalkan opname" }).click();
    await page.context().clearCookies();

    await login(page, "OWNER");
    await page.goto("/admin/pembelian/baru");
    await page.getByLabel("Cari part").fill("oli");
    await page.getByRole("option").first().click();
    await page.getByLabel("Cari part").fill("filter");
    await page.getByRole("option").first().click();
    await noHScroll();
    await shot("admin-pembelian-baru");
    await page.goto("/admin/supplier");
    await shot("admin-supplier");
  });

  test(`screenshot keuangan ${size.name}px`, async ({ page }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width: size.width, height: size.height });
    const shot = (label: string) => page.screenshot({ path: `test-results/screens/${size.name}-${label}.png`, fullPage: true });
    const noHScroll = async () => expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(size.width);
    await login(page, "OWNER");
    await expect(page.getByRole("heading", { name: "Perlu Tindakan" })).toBeVisible();
    await noHScroll();
    await shot("admin-hari-ini-owner");
    for (const [path, label, ready] of [
      ["/admin/keuangan?p=12-bulan", "keuangan-laba-rugi", "Tren per bulan"],
      ["/admin/keuangan?t=kas", "keuangan-kas", "Per akun"],
      ["/admin/keuangan?t=piutang", "keuangan-piutang", "Total piutang"],
      ["/admin/keuangan?t=pengeluaran", "keuangan-pengeluaran", "Kategori"],
      ["/admin/keuangan?t=akun", "keuangan-akun", "Total saldo"],
      ["/admin/analitik", "analitik-operasional", "Unit masuk per bulan"],
      ["/admin/analitik?t=keuangan", "analitik-keuangan", "Margin per kategori part"],
    ] as const) {
      await page.goto(path);
      await expect(page.getByText(ready).first()).toBeVisible();
      await page.waitForTimeout(600); // animasi grafik
      await noHScroll();
      await shot(label);
    }
    await page.goto("/admin/keuangan?t=pengeluaran");
    await page.getByRole("button", { name: "Catat pengeluaran" }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await shot("keuangan-dialog-pengeluaran");
  });
}

for (const size of [
  { name: "360", width: 360, height: 780 },
  { name: "1440", width: 1440, height: 900 },
]) {
  test(`screenshot crm ${size.name}px`, async ({ page }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width: size.width, height: size.height });
    const shot = (label: string) => page.screenshot({ path: `test-results/screens/${size.name}-${label}.png`, fullPage: true });
    const noHScroll = async () => expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(size.width);
    // Halaman publik dulu (tanpa login).
    await page.goto("/ulasan");
    await expect(page.getByRole("heading", { name: "Ulasan pelanggan" })).toBeVisible();
    await noHScroll();
    await shot("ulasan-publik");
    await login(page, "OWNER");
    for (const [path, label, ready] of [
      ["/admin/pelanggan", "crm-pelanggan", "Semua"],
      ["/admin/pengingat?tab=riwayat", "crm-pengingat", "Riwayat"],
      ["/admin/kampanye", "crm-kampanye", "Tidak datang > 6 bulan"],
      ["/admin/ulasan?tab=PUBLISHED", "crm-ulasan", "Tayang"],
    ] as const) {
      await page.goto(path);
      await expect(page.getByText(ready).first()).toBeVisible();
      await noHScroll();
      await shot(label);
    }
    await page.goto("/admin/pelanggan");
    await page.getByRole("main").getByRole("row").nth(1).getByRole("link").first().click();
    await expect(page.getByRole("heading", { name: "Riwayat servis" })).toBeVisible();
    await noHScroll();
    await shot("crm-profil");
    // Kartu pelanggan /k/ dari link di profil.
    const href = await page.getByRole("link", { name: "Buka kartu" }).getAttribute("href");
    await page.goto(href!);
    await expect(page.getByText("Poin kamu")).toBeVisible();
    await noHScroll();
    await shot("kartu-pelanggan");
  });
}

for (const size of [
  { name: "360", width: 360, height: 780 },
  { name: "1440", width: 1440, height: 900 },
]) {
  test(`screenshot tim & pengaturan ${size.name}px`, async ({ page }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width: size.width, height: size.height });
    const shot = (label: string) => page.screenshot({ path: `test-results/screens/${size.name}-${label}.png`, fullPage: true });
    const noHScroll = async () => expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(size.width);
    await login(page, "OWNER");
    for (const [path, label, ready] of [
      ["/admin/tim", "tim-absensi", "Koreksi"],
      ["/admin/tim?t=karyawan", "tim-karyawan", "Joko Prasetyo"],
      ["/admin/tim?t=kasbon", "tim-kasbon", "Catat kasbon"],
      ["/admin/tim?t=gaji", "tim-gaji", "Hitung"],
      ["/admin/audit", "audit", "Terapkan"],
      ["/admin/pengaturan", "pengaturan-profil", "Nama singkat"],
      ["/admin/pengaturan?t=jadwal", "pengaturan-jadwal", "Durasi slot"],
      ["/admin/pengaturan?t=pembayaran", "pengaturan-pembayaran", "QRIS statis"],
      ["/admin/pengaturan?t=template", "pengaturan-template", "Mobil diterima"],
      ["/admin/pengaturan?t=pengguna", "pengaturan-pengguna", "Tambah akun"],
      ["/admin/pengaturan?t=lainnya", "pengaturan-lainnya", "Poin Loyalti"],
      ["/ganti-sandi", "ganti-sandi", "Kata sandi lama"],
    ] as const) {
      await page.goto(path);
      await expect(page.getByText(ready).first()).toBeVisible();
      await noHScroll();
      await shot(label);
    }
  });
}
