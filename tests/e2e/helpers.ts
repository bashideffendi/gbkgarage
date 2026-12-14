import type { Page } from "@playwright/test";

export type RoleKey = "OWNER" | "ADMIN" | "MEKANIK";

export function credentials(role: RoleKey) {
  const email = process.env[`SEED_${role}_EMAIL`];
  const password = process.env[`SEED_${role}_PASSWORD`];
  if (!email || !password) throw new Error(`SEED_${role}_EMAIL / SEED_${role}_PASSWORD belum diatur.`);
  return { email, password };
}

export async function login(page: Page, role: RoleKey, path = "/masuk") {
  const { email, password } = credentials(role);
  await page.goto(path);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Kata sandi").fill(password);
  await page.getByRole("button", { name: "Masuk" }).click();
}
