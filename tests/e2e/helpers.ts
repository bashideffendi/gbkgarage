import type { Cookie, Page } from "@playwright/test";

export type RoleKey = "OWNER" | "ADMIN" | "MEKANIK";

export function credentials(role: RoleKey) {
  const email = process.env[`SEED_${role}_EMAIL`];
  const password = process.env[`SEED_${role}_PASSWORD`];
  if (!email || !password) throw new Error(`SEED_${role}_EMAIL / SEED_${role}_PASSWORD belum diatur.`);
  return { email, password };
}

// Sesi per peran dipakai ulang dalam satu worker: login lewat form dibatasi 10 kali per menit (lib/auth.ts).
const sessions = new Map<RoleKey, Cookie[]>();

export async function login(page: Page, role: RoleKey, path = "/masuk") {
  const cached = sessions.get(role);
  if (cached && path === "/masuk") {
    await page.context().addCookies(cached);
    await page.goto("/admin");
    if (/\/admin$/.test(new URL(page.url()).pathname)) return;
    sessions.delete(role);
    await page.context().clearCookies();
  }
  const { email, password } = credentials(role);
  await page.goto(path);
  // Kolom "Username" juga menerima email untuk akun lama (D117).
  await page.getByLabel("Username").fill(email);
  await page.getByLabel("Kata sandi").fill(password);
  await page.getByRole("button", { name: "Masuk" }).click();
  try {
    await page.waitForURL(/\/admin$/, { timeout: 15_000 });
    sessions.set(role, await page.context().cookies());
  } catch {
    // Biarkan test yang memeriksa hasilnya.
  }
}
