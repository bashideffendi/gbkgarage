import { expect, test } from "@playwright/test";
import { E2E_CRON_SECRET } from "../../playwright.config";
import { login } from "./helpers";

// F1: halaman publik + SEO, langganan push, dan tugas harian.

test("halaman publik layanan, kontak, privasi, ketentuan", async ({ page }) => {
  await page.goto("/layanan");
  await expect(page.getByRole("heading", { level: 1, name: "Layanan dan harga" })).toBeVisible();
  await expect(page.getByText("Ganti oli").first()).toBeVisible();

  await page.goto("/kontak");
  await expect(page.getByRole("heading", { level: 1, name: "Kontak dan lokasi" })).toBeVisible();
  const ld = await page.locator('script[type="application/ld+json"]').first().textContent();
  expect(JSON.parse(ld!)["@type"]).toBe("AutoRepair");

  await page.goto("/privasi");
  await expect(page.getByRole("heading", { level: 1, name: "Kebijakan privasi" })).toBeVisible();
  await page.getByRole("contentinfo").getByRole("link", { name: "Ketentuan layanan" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Ketentuan layanan" })).toBeVisible();

  const robots = await (await page.request.get("/robots.txt")).text();
  expect(robots).toContain("Disallow: /admin");
  expect(robots).toContain("Sitemap:");
  const sitemap = await (await page.request.get("/sitemap.xml")).text();
  expect(sitemap).toContain("/layanan</loc>");
  expect(sitemap).toContain("/toko/p/");

  const manifest = await (await page.request.get("/manifest.webmanifest")).json();
  expect(manifest.start_url).toBe("/admin");
});

test("langganan push hanya untuk user yang masuk", async ({ page }) => {
  const sub = { endpoint: "https://push.example.test/e2e-endpoint", keys: { p256dh: "B".repeat(87), auth: "A".repeat(22) } };
  const anon = await page.request.post("/api/push/subscribe", { data: sub });
  expect(anon.status()).toBe(401);

  await login(page, "ADMIN");
  await expect(page).toHaveURL(/\/admin$/);
  const saved = await page.request.post("/api/push/subscribe", { data: sub });
  expect(saved.status()).toBe(200);
  const bad = await page.request.post("/api/push/subscribe", { data: { endpoint: "http://insecure.test/x", keys: sub.keys } });
  expect(bad.status()).toBe(400);
  const removed = await page.request.delete("/api/push/subscribe", { data: { endpoint: sub.endpoint } });
  expect(removed.status()).toBe(200);

  await page.getByRole("button", { name: /^Notifikasi/i }).click();
  await page.getByRole("link", { name: "Atur notifikasi push di perangkat ini" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Notifikasi" })).toBeVisible();
  await expect(page.getByText("Pakai di iPhone")).toBeVisible();
});

test("tugas harian butuh secret dan idempoten", async ({ request }) => {
  expect((await request.post("/api/cron/daily")).status()).toBe(401);
  expect((await request.post("/api/cron/daily", { headers: { "x-cron-secret": "salah" } })).status()).toBe(401);

  const first = await request.post("/api/cron/daily", { headers: { "x-cron-secret": E2E_CRON_SECRET } });
  expect(first.status()).toBe(200);
  const second = await request.post("/api/cron/daily", { headers: { "x-cron-secret": E2E_CRON_SECRET } });
  expect(second.status()).toBe(200);
  const body = await second.json();
  expect(body.result.skipped).toBe(true);
});
