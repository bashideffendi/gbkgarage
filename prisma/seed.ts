import "./load-env";
import { hashPassword } from "better-auth/crypto";
import { db } from "@/lib/db";
import { adjustStock } from "@/lib/stock";
import { generateToken } from "@/lib/token";
import { SETTING_KEYS } from "@/modules/settings/schema";
import type { Role } from "@/lib/rbac";
import { buildSampleCustomers } from "./seed/sample/people";
import { sampleProductCategories, sampleProducts } from "./seed/sample/products";
import { seedCrm } from "./seed/sample/crm";
import { seedHistory } from "./seed/sample/history";
import { seedHr } from "./seed/sample/hr";
import { sampleServices } from "./seed/sample/services";
import * as sample from "./seed/sample/settings";

// pnpm db:seed               → lokal: data contoh lengkap
// pnpm db:seed -- --sample    → produksi prototipe: data contoh lengkap
// pnpm db:seed -- --owner-only → akun OWNER + Setting saja
// Semua baris contoh ber-ID "smp_" supaya bisa dihapus tepat dengan `pnpm db:clear-sample`.

const args = new Set(process.argv.slice(2));
const isProduction = process.env.NODE_ENV === "production";
const mode = args.has("--owner-only") ? "owner-only" : args.has("--sample") || !isProduction ? "sample" : null;

if (!mode) {
  console.error("Di produksi, seed butuh flag eksplisit: --sample atau --owner-only.");
  process.exit(1);
}

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} belum diatur di environment.`);
  return value;
}

async function ensureUser(input: { id: string; name: string; email: string; password: string; role: Role }) {
  const existing = await db.user.findUnique({ where: { email: input.email }, select: { id: true } });
  if (existing) return "ada";
  const password = await hashPassword(input.password);
  await db.user.create({
    data: {
      id: input.id,
      name: input.name,
      email: input.email,
      emailVerified: true,
      role: input.role,
      active: true,
      mustChangePassword: false,
      accounts: { create: { id: `${input.id}_cred`, accountId: input.id, providerId: "credential", password } },
    },
  });
  return "dibuat";
}

/** Setting hanya dibuat kalau belum ada, supaya isian pemilik tidak tertimpa. */
async function ensureSetting(key: string, value: unknown) {
  const existing = await db.setting.findUnique({ where: { key }, select: { key: true } });
  if (existing) return;
  await db.setting.create({ data: { key, value: value as object } });
}

async function main() {
  console.log(`Seed mode: ${mode}`);

  const owner = await ensureUser({
    id: "usr_owner",
    name: "Pemilik GBK",
    email: required("SEED_OWNER_EMAIL"),
    password: required("SEED_OWNER_PASSWORD"),
    role: "OWNER",
  });
  console.log(`OWNER: ${owner}`);

  await ensureSetting(SETTING_KEYS.sampleFlags, sample.sampleFlags);
  await ensureSetting(SETTING_KEYS.business, sample.businessProfile);
  await ensureSetting(SETTING_KEYS.schedule, sample.schedule);
  await ensureSetting(SETTING_KEYS.bank, sample.bank);
  await ensureSetting(SETTING_KEYS.brand, sample.brand);
  await ensureSetting(SETTING_KEYS.generations, sample.generations);

  if (mode === "owner-only") return;

  for (const [role, envPrefix, name] of [
    ["ADMIN", "SEED_ADMIN", "Admin Contoh"],
    ["MEKANIK", "SEED_MEKANIK", "Mekanik Contoh"],
  ] as const) {
    const status = await ensureUser({
      id: `smp_usr_${role.toLowerCase()}`,
      name,
      email: required(`${envPrefix}_EMAIL`),
      password: required(`${envPrefix}_PASSWORD`),
      role,
    });
    console.log(`${role}: ${status}`);
  }

  // Katalog jasa contoh. Baris yang sudah ada tidak ditimpa.
  for (const [index, service] of sampleServices.entries()) {
    await db.serviceItem.upsert({
      where: { id: `smp_svc_${service.slug}` },
      update: {},
      create: { id: `smp_svc_${service.slug}`, ...service, sortOrder: (index + 1) * 10 },
    });
  }
  console.log(`Jasa contoh: ${sampleServices.length}`);

  // Akun kas contoh (T6): kas tunai + rekening penampung transfer/QRIS.
  for (const [index, account] of [
    { id: "smp_acc_kas", name: "Kas Tunai", kind: "CASH" as const, accountNumber: null },
    { id: "smp_acc_bank", name: "Bank Contoh", kind: "BANK" as const, accountNumber: "0000000000" },
  ].entries()) {
    await db.cashAccount.upsert({ where: { id: account.id }, update: {}, create: { ...account, sortOrder: (index + 1) * 10 } });
  }

  // Toko contoh: kategori, produk, dan stok awal lewat StockMovement ADJUSTMENT (SPEC 6.5).
  for (const [index, category] of sampleProductCategories.entries()) {
    await db.productCategory.upsert({
      where: { id: `smp_cat_${category.slug}` },
      update: {},
      create: { id: `smp_cat_${category.slug}`, ...category, sortOrder: (index + 1) * 10 },
    });
  }
  let createdProducts = 0;
  for (const { category, onHand, ...product } of sampleProducts) {
    const id = `smp_prd_${product.slug}`;
    const exists = await db.product.findUnique({ where: { id }, select: { id: true } });
    if (exists) continue;
    await db.$transaction(async (tx) => {
      await tx.product.create({
        data: { id, ...product, categoryId: `smp_cat_${category}`, imageUrl: `/images/products/${product.slug}.webp` },
      });
      if (onHand > 0) {
        await adjustStock(tx, { productId: id, qty: onHand, type: "ADJUSTMENT", unitCost: product.costAvg, note: "Stok awal data contoh" });
      }
    });
    createdProducts++;
  }
  console.log(`Produk contoh: ${sampleProducts.length} (baru ${createdProducts})`);

  // Supplier contoh (F4). Nama fiktif; pembelian dicatat sendiri dari /admin/pembelian.
  const sampleSuppliers = [
    { slug: "sumber-part", name: "Sumber Part Solo (contoh)", phone: "6281200000101", address: "Jl. Contoh No. 1, Surakarta" },
    { slug: "mitra-oli", name: "Mitra Oli Kartasura (contoh)", phone: "6281200000102", address: "Kartasura, Sukoharjo" },
    { slug: "daihatsu-parts", name: "Distributor Part Daihatsu (contoh)", phone: "6281200000103", address: "Semarang" },
    { slug: "aki-jaya", name: "Aki Jaya (contoh)", phone: "6281200000104", address: "Klaten" },
    { slug: "online", name: "Toko Online Part (contoh)", phone: null, address: null },
  ];
  for (const sup of sampleSuppliers) {
    const { slug, ...data } = sup;
    await db.supplier.upsert({ where: { id: `smp_sup_${slug}` }, update: {}, create: { id: `smp_sup_${slug}`, ...data } });
  }
  console.log(`Supplier contoh: ${sampleSuppliers.length}`);

  const customers = buildSampleCustomers();
  for (const c of customers) {
    await db.customer.upsert({
      where: { id: c.id },
      update: {},
      create: {
        id: c.id,
        name: c.name,
        phone: c.phone,
        source: c.source,
        tags: c.tags,
        cardToken: generateToken(),
        vehicles: { create: c.vehicles },
      },
    });
  }
  console.log(`Pelanggan contoh: ${customers.length}, kendaraan: ${customers.reduce((n, c) => n + c.vehicles.length, 0)}`);

  // Riwayat 12 bulan untuk laporan keuangan & analitik (F5).
  const history = await seedHistory(db);
  console.log(history.skipped ? "Riwayat contoh: sudah ada" : "Riwayat contoh:", history.skipped ? "" : history);
  // Ulasan & riwayat pengingat (F6). Antrean pengingat hari ini dibuat oleh cron harian, bukan seed.
  console.log("CRM contoh:", await seedCrm(db));
  console.log("SDM contoh:", await seedHr(db));
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
