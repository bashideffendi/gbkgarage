import { PrismaPg } from "@prisma/adapter-pg";
import { expect, test } from "@playwright/test";
import { PrismaClient } from "../../src/generated/prisma/client";
import { login } from "./helpers";

// D63 (F7): Pengaturan. Simpan profil menghapus penanda contoh; template WA bisa diubah & dikembalikan;
// OWNER membuat akun → pemilik akun wajib ganti kata sandi sementara; ADMIN tidak melihat tab sensitif.

test.describe.configure({ mode: "serial" });
test.setTimeout(180_000);

const NEW_EMAIL = "e2e.mekanik.baru@gbk.test";
const KEYS = ["sample.flags", "business.profile", "booking.schedule", "wa.templates"];

function prisma() {
  return new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL_TEST! }) });
}

let snapshot: Array<{ key: string; value: unknown }> = [];

test.beforeAll(async () => {
  const db = prisma();
  try {
    snapshot = await db.setting.findMany({ where: { key: { in: KEYS } }, select: { key: true, value: true } });
    await db.user.deleteMany({ where: { email: NEW_EMAIL } });
    // Mulai dari kondisi "nomor WA belum diatur" supaya alur simpan pertama teruji.
    const flags = (snapshot.find((r) => r.key === "sample.flags")?.value as string[] | undefined) ?? [];
    const profile = snapshot.find((r) => r.key === "business.profile")?.value as Record<string, unknown> | undefined;
    await db.setting.upsert({
      where: { key: "sample.flags" },
      update: { value: [...new Set([...flags, "waNumber"])] },
      create: { key: "sample.flags", value: [...new Set([...flags, "waNumber"])] },
    });
    if (profile) await db.setting.update({ where: { key: "business.profile" }, data: { value: { ...profile, waNumber: null } } });
  } finally {
    await db.$disconnect();
  }
});

test.afterAll(async () => {
  // Kembalikan Setting supaya spec lain (penanda contoh, jadwal) tidak terpengaruh.
  const db = prisma();
  try {
    await db.setting.deleteMany({ where: { key: { in: KEYS } } });
    for (const row of snapshot) await db.setting.create({ data: { key: row.key, value: row.value as object } });
    await db.user.deleteMany({ where: { email: NEW_EMAIL } });
  } finally {
    await db.$disconnect();
  }
});

test("OWNER menyimpan profil: nomor WA tersimpan 62… dan penanda contoh hilang", async ({ page }) => {
  await login(page, "OWNER");
  await page.goto("/admin/pengaturan");
  const main = page.getByRole("main");
  await expect(main.getByText("Masih data contoh. Simpan nomor WhatsApp")).toBeVisible();
  await main.getByLabel("Nomor WhatsApp bengkel").fill("0812-9999-8888");
  await main.getByRole("button", { name: "Simpan" }).click();
  await expect(page.getByText("Profil bengkel tersimpan.")).toBeVisible();
  await expect(main.getByText("Masih data contoh. Simpan nomor WhatsApp")).toHaveCount(0);

  const db = prisma();
  try {
    const profile = await db.setting.findUnique({ where: { key: "business.profile" } });
    expect((profile?.value as { waNumber: string }).waNumber).toBe("6281299998888");
    const flags = await db.setting.findUnique({ where: { key: "sample.flags" } });
    expect(flags?.value as string[]).not.toContain("waNumber");
    const log = await db.auditLog.findFirst({ where: { action: "settings.business" }, orderBy: { at: "desc" } });
    expect(log).not.toBeNull();
  } finally {
    await db.$disconnect();
  }

  // Jam buka: jam tutup sebelum jam buka ditolak.
  await page.goto("/admin/pengaturan?t=jadwal");
  await main.getByLabel("Tutup Senin").fill("07:00");
  await main.getByRole("button", { name: "Simpan" }).click();
  await expect(page.getByText("Jam tutup harus setelah jam buka.")).toBeVisible();
  await main.getByLabel("Tutup Senin").fill("16:00");
  await main.getByRole("button", { name: "Simpan" }).click();
  await expect(page.getByText(/Jam buka tersimpan/)).toBeVisible();
});

test("Template WA: variabel asing ditolak, ubah, lalu kembalikan ke bawaan", async ({ page }) => {
  await login(page, "OWNER");
  await page.goto("/admin/pengaturan?t=template");
  const box = page.getByLabel("Mobil diterima");
  await box.fill("Mobil {plat} sudah kami terima, {sapaan}.");
  const form = page.locator("form").filter({ has: box });
  await form.getByRole("button", { name: "Simpan" }).click();
  await expect(page.getByText("Variabel tidak dikenal: {sapaan}.")).toBeVisible();
  await box.fill("Mobil {plat} sudah kami terima. Pantau servisnya di {link}.");
  await form.getByRole("button", { name: "Simpan" }).click();
  await expect(page.getByText('Template "Mobil diterima" tersimpan.')).toBeVisible();
  await expect(form.getByText("Diubah")).toBeVisible();
  await form.getByRole("button", { name: "Bawaan" }).click();
  await expect(page.getByText("Template dikembalikan ke bawaan.")).toBeVisible();
  await expect(box).toHaveValue(/Progres servis, hasil pemeriksaan/);
});

test("OWNER membuat akun; pemilik akun wajib ganti kata sandi; lalu dinonaktifkan", async ({ page, browser }) => {
  await login(page, "OWNER");
  await page.goto("/admin/pengaturan?t=pengguna");
  await page.getByRole("button", { name: "Tambah akun" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Nama").fill("Mekanik Baru");
  await dialog.getByLabel("Email").fill(NEW_EMAIL);
  await dialog.getByLabel("Peran").selectOption("MEKANIK");
  await dialog.getByRole("button", { name: "Buat akun" }).click();
  const temp = (await page.getByTestId("temp-password").textContent())?.trim() ?? "";
  expect(temp).toMatch(/^[a-z2-9]{4}-[a-z2-9]{4}-[a-z2-9]{4}$/);
  await page.getByRole("button", { name: "Selesai" }).click();
  const row = page.getByRole("main").getByRole("listitem").filter({ hasText: NEW_EMAIL });
  await expect(row.getByText("Belum ganti sandi")).toBeVisible();

  // Akun baru masuk → dipaksa ke /ganti-sandi, dashboard belum bisa dibuka.
  const ctx = await browser.newContext({ locale: "id-ID", timezoneId: "Asia/Jakarta" });
  const p2 = await ctx.newPage();
  await p2.goto("/masuk");
  await p2.getByLabel("Username").fill(NEW_EMAIL);
  await p2.getByLabel("Kata sandi").fill(temp);
  await p2.getByRole("button", { name: "Masuk" }).click();
  await p2.waitForURL(/\/ganti-sandi$/);
  await p2.goto("/admin/mekanik");
  await expect(p2).toHaveURL(/\/ganti-sandi$/);
  await p2.getByLabel("Kata sandi lama").fill(temp);
  await p2.getByLabel("Kata sandi baru", { exact: true }).fill("rahasia-baru-123");
  await p2.getByLabel("Ulangi kata sandi baru").fill("rahasia-baru-123");
  await p2.getByRole("button", { name: "Simpan kata sandi" }).click();
  await p2.waitForURL(/\/admin$/);

  // Dinonaktifkan OWNER → sesinya langsung putus.
  await page.reload();
  await row.getByRole("button", { name: "Nonaktifkan" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Nonaktifkan" }).click();
  await expect(page.getByText("Akun Mekanik Baru dinonaktifkan.")).toBeVisible();
  await p2.goto("/admin");
  await expect(p2).toHaveURL(/\/masuk/);
  await ctx.close();
});

test("ADMIN: tab Pembayaran & Pengguna tidak ada dan tidak bisa dibuka lewat URL", async ({ page }) => {
  await login(page, "ADMIN");
  await page.goto("/admin/pengaturan?t=pengguna");
  const tabs = page.getByRole("navigation", { name: "Tab" });
  await expect(tabs.getByRole("link", { name: "Profil" })).toHaveAttribute("aria-current", "page");
  await expect(tabs.getByRole("link", { name: "Pembayaran" })).toHaveCount(0);
  await expect(tabs.getByRole("link", { name: "Pengguna" })).toHaveCount(0);
  await page.goto("/admin/pengaturan?t=pembayaran");
  await expect(page.getByLabel("Nomor rekening")).toHaveCount(0);
  await expect(page.getByLabel("Nama singkat")).toBeVisible();
});

test("Command palette mencari plat; ? membuka lembar shortcut; g e ke Pengaturan; audit bisa difilter", async ({ page }) => {
  await login(page, "OWNER");
  await page.goto("/admin");
  await page.keyboard.press("ControlOrMeta+k");
  const palette = page.getByRole("dialog", { name: "Pencarian dan perintah" });
  await palette.getByRole("combobox").fill("H6853");
  const hit = palette.getByRole("group", { name: "Kendaraan" }).getByRole("option").first();
  await expect(hit).toBeVisible();
  await hit.click();
  await expect(page).toHaveURL(/\/admin\/pelanggan\/smp_/);

  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.locator("body").click();
  await page.keyboard.press("?");
  await expect(page.getByRole("dialog", { name: "Shortcut keyboard" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.keyboard.press("g");
  await page.keyboard.press("e");
  await expect(page).toHaveURL(/\/admin\/pengaturan$/);

  await page.goto("/admin/audit");
  await page.locator("body").click();
  await page.keyboard.press("/");
  await expect(page.getByPlaceholder("Mis. void, payroll")).toBeFocused();
  await page.keyboard.type("auth.login");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/q=auth.login/);
  const rows = page.getByRole("main").locator("details");
  await expect(rows.first()).toContainText("auth.login");
  const n = await rows.count();
  for (let i = 0; i < Math.min(n, 10); i++) await expect(rows.nth(i)).toContainText("auth.login");
});
