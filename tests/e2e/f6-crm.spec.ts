import { PrismaPg } from "@prisma/adapter-pg";
import { devices, expect, test } from "@playwright/test";
import { E2E_CRON_SECRET } from "../../playwright.config";
import { PrismaClient } from "../../src/generated/prisma/client";
import { shortName } from "../../src/modules/crm/service";
import { login } from "./helpers";

// Kriteria F6 (SPEC 14): cron membuat tindak lanjut + link ulasan → pelanggan mengisi /r/ → admin memoderasi
// → tampil di /ulasan setelah revalidate. Juga hak akses CRM per peran.

test.describe.configure({ mode: "serial" });
test.setTimeout(180_000);

const comment = `Ulasan uji e2e ${Date.now().toString(36)}: mekaniknya teliti dan ramah.`;
let reviewToken = "";
let plate = "";
let customerName = "";

function prisma() {
  return new PrismaClient({
    adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL_TEST! }),
  });
}

test("cron harian membuat pengingat tindak lanjut dan link ulasan", async ({
  request,
}) => {
  const db = prisma();
  try {
    const wo = await db.workOrder.findFirstOrThrow({
      where: {
        id: { startsWith: "smp_h_" },
        status: "DONE",
        review: null,
        customer: { waOptOut: false },
      },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        vehicle: { select: { plate: true } },
        customer: { select: { name: true } },
      },
    });
    plate = wo.vehicle.plate;
    customerName = wo.customer.name;
    await db.workOrder.update({
      where: { id: wo.id },
      data: { pickedUpAt: new Date(Date.now() - 4 * 86_400_000) },
    });
    await db.cronRun.deleteMany({ where: { job: "daily" } });
    const res = await request.post("/api/cron/daily", {
      headers: { "x-cron-secret": E2E_CRON_SECRET },
    });
    expect(res.status()).toBe(200);
    // Run kedua (CronRun sama) tidak membuat apa pun; generateReminders sendiri juga idempoten (integration test).
    await db.cronRun.deleteMany({ where: { job: "daily" } });
    expect(
      (
        await request.post("/api/cron/daily", {
          headers: { "x-cron-secret": E2E_CRON_SECRET },
        })
      ).status(),
    ).toBe(200);
    const reviews = await db.review.findMany({ where: { workOrderId: wo.id } });
    expect(reviews).toHaveLength(1);
    expect(reviews[0]!.status).toBe("AWAITING");
    reviewToken = reviews[0]!.token;
    expect(
      await db.serviceReminder.count({
        where: { workOrderId: wo.id, kind: "FOLLOW_UP" },
      }),
    ).toBe(1);
  } finally {
    await db.$disconnect();
  }
});

test("ADMIN melihat pengingat & profil pelanggan; MEKANIK ditolak", async ({
  browser,
}) => {
  const admin = await browser.newPage();
  await login(admin, "ADMIN");
  await admin.goto("/admin/pengingat?jenis=FOLLOW_UP");
  const row = admin
    .getByRole("listitem")
    .filter({ hasText: customerName })
    .filter({ has: admin.getByRole("button", { name: "Kirim WA" }) });
  await expect(row.first()).toBeVisible();
  await admin.goto("/admin/pelanggan");
  await expect(admin.getByRole("heading", { name: "Pelanggan" })).toBeVisible();
  await admin.getByRole("main").getByRole("row").nth(1).getByRole("link").first().click();
  await expect(
    admin.getByRole("heading", { name: "Riwayat servis" }),
  ).toBeVisible();
  // Tombol anonimkan khusus OWNER.
  await expect(admin.getByRole("button", { name: "Anonimkan" })).toHaveCount(0);
  await admin.close();

  const mech = await browser.newPage();
  await login(mech, "MEKANIK");
  for (const path of [
    "/admin/pelanggan",
    "/admin/pengingat",
    "/admin/kampanye",
    "/admin/ulasan",
  ]) {
    await mech.goto(path);
    await expect(mech.getByText(/untuk Pemilik dan Admin/), path).toBeVisible();
  }
  await mech.close();
});

test("pelanggan mengisi ulasan lewat /r/ dari HP", async ({ browser }) => {
  const context = await browser.newContext({
    ...devices["Pixel 7"],
    locale: "id-ID",
  });
  const page = await context.newPage();
  {
    expect(reviewToken).not.toBe("");
    await page.goto(`/r/${reviewToken}`);
    await expect(
      page.getByRole("heading", { name: /bagaimana servisnya/i }),
    ).toBeVisible();
    // Tanpa bintang → pesan galat, tidak terkirim.
    await page.getByRole("button", { name: "Kirim ulasan" }).click();
    await expect(page.getByRole("alert").filter({ hasText: "Pilih bintang" })).toBeVisible();
    await page.getByRole("radio", { name: /^5 bintang/i }).click();
    await page.getByLabel(/Ceritakan pengalamanmu/).fill(comment);
    await expect(
      page.getByRole("checkbox", { name: /Boleh ditampilkan/i }),
    ).toBeChecked();
    await page.waitForTimeout(3_000); // waktu isi minimum (anti-bot)
    await page.getByRole("button", { name: "Kirim ulasan" }).click();
    // Setelah terkirim, halaman menampilkan konfirmasi (dari form, atau render ulang server).
    await expect(page.getByRole("heading", { name: /Terima kasih!|Ulasanmu sudah kami terima/i })).toBeVisible();
    // Link yang sama tidak bisa dipakai dua kali.
    await page.reload();
    await expect(
      page.getByRole("heading", { name: "Ulasanmu sudah kami terima" }),
    ).toBeVisible();
    // Token asal-asalan → halaman tidak berlaku.
    await page.goto(`/r/${"x".repeat(43)}`);
    await expect(
      page.getByRole("heading", { name: "Link ulasan tidak berlaku" }),
    ).toBeVisible();
  }
  await context.close();
});

test("ADMIN menayangkan ulasan → tampil di /ulasan", async ({ page }) => {
  await page.goto("/ulasan");
  await expect(page.getByText(comment)).toHaveCount(0);
  await login(page, "ADMIN");
  await page.goto("/admin/ulasan");
  const card = page.getByRole("listitem").filter({ hasText: comment });
  await expect(card).toBeVisible();
  await card.getByRole("button", { name: "Tayangkan" }).click();
  await expect(page.getByText("Ulasan tayang di website.")).toBeVisible();
  await page.goto("/ulasan");
  const published = page.getByRole("figure").filter({ hasText: comment });
  await expect(published).toBeVisible();
  // Nama tayang hanya nama depan + inisial, tanpa plat.
  await expect(published).not.toContainText(plate);
  await expect(published).toContainText(shortName(customerName));
  if (shortName(customerName) !== customerName)
    await expect(published).not.toContainText(customerName);
});
