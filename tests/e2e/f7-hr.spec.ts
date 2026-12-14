import { PrismaPg } from "@prisma/adapter-pg";
import { devices, expect, test } from "@playwright/test";
import { PrismaClient } from "../../src/generated/prisma/client";
import { login } from "./helpers";

// Kriteria F7 (SPEC 7.10): mekanik absen Masuk/Pulang dari HP; ADMIN mengoreksi absensi tanpa melihat gaji;
// OWNER menghitung gaji (prorata + komisi − kasbon), membayar (kas PAYROLL), dan membuka slip.

test.describe.configure({ mode: "serial" });
test.setTimeout(180_000);

function prisma() {
  return new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL_TEST! }) });
}

test.beforeAll(async () => {
  // Bersihkan absensi hari ini & penggajian draf supaya test bisa diulang.
  const db = prisma();
  try {
    const startToday = new Date(new Date().setUTCHours(-7, 0, 0, 0));
    const start = startToday.getTime() > Date.now() ? new Date(startToday.getTime() - 86_400_000) : startToday;
    await db.attendance.deleteMany({ where: { employeeId: "smp_emp_mekanik", date: { gte: start } } });
    const payrolls = await db.payroll.findMany({ where: { employeeId: { startsWith: "smp_emp_" } }, select: { id: true } });
    const ids = payrolls.map((p) => p.id);
    await db.cashEntry.deleteMany({ where: { kind: "PAYROLL", refId: { in: ids } } });
    await db.cashAdvance.updateMany({ where: { payrollId: { in: ids } }, data: { payrollId: null } });
    await db.payroll.deleteMany({ where: { id: { in: ids } } });
  } finally {
    await db.$disconnect();
  }
});

test("MEKANIK absen Masuk lalu Pulang dari HP", async ({ browser }) => {
  const context = await browser.newContext({ ...devices["Pixel 7"], locale: "id-ID", timezoneId: "Asia/Jakarta" });
  const page = await context.newPage();
  await login(page, "MEKANIK");
  await page.goto("/admin/mekanik");
  const card = page.getByRole("region", { name: "Absen saya" });
  await expect(card).toContainText("Belum absen");
  await card.getByRole("button", { name: "Masuk" }).click();
  await expect(page.getByText("Absen masuk tercatat.")).toBeVisible();
  await expect(card).toContainText(/Masuk \d{2}\.\d{2}/);
  await card.getByRole("button", { name: "Pulang" }).click();
  await expect(page.getByText("Absen pulang tercatat.")).toBeVisible();
  await expect(card).toContainText(/Pulang \d{2}\.\d{2}/);
  await expect(card.getByRole("button")).toHaveCount(0);
  // Halaman Tim untuk MEKANIK hanya kartu absen, tanpa data orang lain.
  await page.goto("/admin/tim");
  await expect(page.getByRole("heading", { name: "Absensi" })).toBeVisible();
  await expect(page.getByText("Joko Prasetyo")).toHaveCount(0);
  await context.close();
});

test("ADMIN mengoreksi absensi; gaji & kasbon tidak terkirim ke ADMIN", async ({ page }) => {
  await login(page, "ADMIN");
  await page.goto("/admin/tim");
  const row = page.getByRole("listitem").filter({ hasText: "Joko Prasetyo" });
  await row.getByRole("button", { name: /Koreksi absensi/i }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Status").selectOption("SICK");
  await dialog.getByRole("button", { name: "Simpan" }).click();
  await expect(dialog.getByText("Tulis alasan koreksi.")).toBeVisible();
  await dialog.getByLabel("Alasan koreksi").fill("Izin sakit via WA");
  await dialog.getByRole("button", { name: "Simpan" }).click();
  await expect(page.getByText("Absensi diperbarui.")).toBeVisible();
  await expect(row).toContainText("Sakit");
  await expect(page.getByRole("link", { name: "Gaji" })).toHaveCount(0);
  for (const path of ["/admin/tim?t=karyawan", "/admin/tim?t=gaji", "/admin/tim?t=kasbon"]) {
    const html = await (await page.request.get(path)).text();
    expect(html, path).not.toContain("2.300.000");
    expect(html, path).not.toContain("baseSalary\":2");
  }
  const slip = await page.request.get("/admin/tim/gaji/xyz");
  expect(await slip.text()).toContain("Slip gaji hanya untuk Pemilik");
});

test("OWNER menghitung gaji, membayar, dan membuka slip", async ({ page }) => {
  await login(page, "OWNER");
  await page.goto("/admin/tim?t=gaji");
  await page.getByRole("button", { name: "Hitung gaji bulan ini" }).click();
  await expect(page.getByText(/draf dibuat/)).toBeVisible();
  const joko = page.getByRole("listitem").filter({ hasText: "Joko Prasetyo" });
  await expect(joko).toContainText("kasbon −Rp300.000");
  await expect(joko.getByText("Draf")).toBeVisible();

  // Bonus menghitung ulang total.
  const before = await joko.locator(".text-base.font-semibold").innerText();
  await joko.getByRole("button", { name: "Bonus Joko Prasetyo" }).click();
  await page.getByRole("dialog").getByLabel("Bonus").fill("100000");
  await page.getByRole("dialog").getByRole("button", { name: "Simpan" }).click();
  await expect(page.getByText("Gaji dihitung ulang.")).toBeVisible();
  const n = (s: string) => Number(s.replace(/[^\d]/g, ""));
  await expect.poll(async () => n(await joko.locator(".text-base.font-semibold").innerText())).toBe(n(before) + 100_000);
  const total = n(await joko.locator(".text-base.font-semibold").innerText());

  await joko.getByRole("button", { name: "Bayar" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Bayar" }).click();
  await expect(page.getByText("Gaji dibayar.")).toBeVisible();
  await expect(joko.getByText(/Dibayar/)).toBeVisible();

  const db = prisma();
  try {
    const p = await db.payroll.findFirstOrThrow({ where: { employeeId: "smp_emp_joko", paidAt: { not: null } }, orderBy: { paidAt: "desc" } });
    expect(p.total).toBe(total);
    const cash = await db.cashEntry.findMany({ where: { refId: p.id, kind: "PAYROLL" } });
    expect(cash).toHaveLength(1);
    expect(cash[0]!.amount).toBe(total);
    expect(cash[0]!.direction).toBe("OUT");
    expect(await db.cashAdvance.count({ where: { id: "smp_adv_0001", payrollId: p.id } })).toBe(1);
  } finally {
    await db.$disconnect();
  }

  await joko.getByRole("link", { name: "Slip" }).click();
  await expect(page.getByText("SLIP GAJI")).toBeVisible();
  await expect(page.getByRole("definition").filter({ hasText: "Joko Prasetyo" })).toBeVisible();
  await expect(page.getByText("Potongan kasbon")).toBeVisible();
  // Yang sudah dibayar tidak bisa dihitung ulang.
  await page.goto("/admin/tim?t=gaji");
  await page.getByRole("button", { name: "Hitung ulang" }).click();
  await expect(page.getByText(/dihitung ulang/).first()).toBeVisible();
  await expect(page.getByRole("listitem").filter({ hasText: "Joko Prasetyo" }).getByText(/Dibayar/)).toBeVisible();
});
