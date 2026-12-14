import { execSync } from "node:child_process";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { AuthUser } from "@/lib/rbac";

// Kriteria F5: angka laporan cocok dengan query uji independen.
// (1) Data buatan di periode terisolasi (Mei 2031) → angka pasti. (2) Seluruh data di DB test (termasuk seed) → dibandingkan
// dengan hitungan JS dari findMany biasa, tanpa SQL laporan.

try {
  process.loadEnvFile();
} catch {
  // CI mengisi env sendiri
}
const url = process.env.DATABASE_URL_TEST;
const usable = !!url && new URL(url).pathname.endsWith("_test");

describe.skipIf(!usable)("laporan keuangan", () => {
  const P = "itest_fin5";
  const owner: AuthUser = { id: `${P}_owner`, name: "Owner", email: "o@example.test", role: "OWNER" };
  const admin: AuthUser = { id: `${P}_admin`, name: "Admin", email: "a@example.test", role: "ADMIN" };
  const ids = { cus: `${P}_cus`, cat: `${P}_cat`, pcat: `${P}_pcat`, part: `${P}_part`, kas: `${P}_kas`, bank: `${P}_bank`, ecat: `${P}_ecat`, veh: `${P}_veh`, wo: `${P}_wo` };
  const may = { from: "2031-05-01", to: "2031-06-01" };
  const at = (d: string, h = "05:00") => new Date(`${d}T${h}:00Z`);
  let db: typeof import("@/lib/db").db;
  let fin: typeof import("@/modules/finance/queries");
  let ana: typeof import("@/modules/analytics/queries");

  async function cleanup() {
    const invs = await db.invoice.findMany({ where: { customerId: ids.cus }, select: { id: true } });
    await db.cashEntry.deleteMany({ where: { accountId: { in: [ids.kas, ids.bank] } } });
    await db.expense.deleteMany({ where: { categoryId: ids.ecat } });
    await db.invoice.deleteMany({ where: { id: { in: invs.map((i) => i.id) } } });
    await db.booking.deleteMany({ where: { customerId: ids.cus } });
    await db.workOrder.deleteMany({ where: { customerId: ids.cus } });
    await db.product.deleteMany({ where: { id: ids.part } });
    await db.productCategory.deleteMany({ where: { id: ids.pcat } });
    await db.expenseCategory.deleteMany({ where: { id: ids.ecat } });
    await db.cashAccount.deleteMany({ where: { id: { in: [ids.kas, ids.bank] } } });
    await db.vehicle.deleteMany({ where: { id: ids.veh } });
    await db.customer.deleteMany({ where: { id: ids.cus } });
  }

  beforeAll(async () => {
    execSync("pnpm exec prisma migrate deploy", { stdio: "ignore", env: { ...process.env, DATABASE_URL: url } });
    process.env.DATABASE_URL = url;
    ({ db } = await import("@/lib/db"));
    fin = await import("@/modules/finance/queries");
    ana = await import("@/modules/analytics/queries");
    await cleanup();

    await db.customer.create({ data: { id: ids.cus, name: "Pelanggan uji", phone: "6281299995001", cardToken: `${P}_card_token_xxxxxxxxxxxxxxxxxxxx` } });
    await db.vehicle.create({ data: { id: ids.veh, customerId: ids.cus, plate: "AD5001ZZ", generation: "G1", year: 2010, transmission: "MT" } });
    await db.productCategory.create({ data: { id: ids.pcat, name: "Kategori uji F5", slug: `${P}-pcat` } });
    await db.product.create({ data: { id: ids.part, sku: `${P}-SKU`, name: "Part uji F5", slug: `${P}-part`, categoryId: ids.pcat, price: 100_000, costAvg: 60_000 } });
    await db.cashAccount.createMany({ data: [{ id: ids.kas, name: "Kas uji F5", kind: "CASH" }, { id: ids.bank, name: "Bank uji F5", kind: "BANK" }] });
    await db.expenseCategory.create({ data: { id: ids.ecat, name: "Beban uji F5" } });

    // WO + booking (datang) dan satu booking tidak datang, di Mei 2031.
    await db.workOrder.create({
      data: {
        id: ids.wo, code: `${P}-W1`, token: `${P}_wo_token_xxxxxxxxxxxxxxxxxxxxxxxxx`, customerId: ids.cus, vehicleId: ids.veh, odometerIn: 1, complaint: "uji",
        status: "DONE", createdAt: at("2031-05-10", "01:00"), startedAt: at("2031-05-10", "02:00"), readyAt: at("2031-05-10", "05:00"), pickedUpAt: at("2031-05-10", "06:00"),
      },
    });
    await db.booking.createMany({
      data: [
        { id: `${P}_bk1`, code: `${P}-B1`, token: `${P}_bk1_token_xxxxxxxxxxxxxxxxxxxxxxx`, tokenExpiresAt: at("2031-06-01"), customerId: ids.cus, vehicleId: ids.veh, slotStart: at("2031-05-10", "01:00"), slotMinutes: 60, status: "CHECKED_IN", workOrderId: ids.wo },
        { id: `${P}_bk2`, code: `${P}-B2`, token: `${P}_bk2_token_xxxxxxxxxxxxxxxxxxxxxxx`, tokenExpiresAt: at("2031-06-01"), customerId: ids.cus, vehicleId: ids.veh, slotStart: at("2031-05-11", "01:00"), slotMinutes: 60, status: "NO_SHOW" },
      ],
    });

    // Nota 1 (PAID): jasa 200rb + 2 part @100rb (modal 60rb) − diskon 20rb = 380rb.
    // Nota 2 (PARTIAL): jasa 100rb, dibayar 40rb. Nota 3 (VOID) dan nota bulan Juni tidak boleh ikut.
    const inv = (n: number, status: "PAID" | "PARTIAL" | "VOID", issuedAt: Date, items: Array<{ kind: "LABOR" | "PART"; qty: number; unitPrice: number; cost?: number }>, discount = 0, paid = 0) => {
      const subtotal = items.reduce((s, i) => s + i.qty * i.unitPrice, 0);
      return db.invoice.create({
        data: {
          id: `${P}_inv${n}`, code: `${P}-N${n}`, source: "WORKORDER", workOrderId: n === 1 ? ids.wo : null, customerId: ids.cus, status, subtotal, discount, total: subtotal - discount, paidTotal: paid, issuedAt,
          items: { create: items.map((i, k) => ({ kind: i.kind, description: `item ${k}`, qty: i.qty, unitPrice: i.unitPrice, unitCostSnapshot: i.cost ?? null, productId: i.kind === "PART" ? ids.part : null })) },
        },
      });
    };
    await inv(1, "PAID", at("2031-05-10"), [{ kind: "LABOR", qty: 1, unitPrice: 200_000 }, { kind: "PART", qty: 2, unitPrice: 100_000, cost: 60_000 }], 20_000, 380_000);
    await inv(2, "PARTIAL", at("2031-05-20"), [{ kind: "LABOR", qty: 1, unitPrice: 100_000 }], 0, 40_000);
    await inv(3, "VOID", at("2031-05-21"), [{ kind: "LABOR", qty: 1, unitPrice: 999_000 }]);
    await inv(4, "PAID", at("2031-06-02"), [{ kind: "LABOR", qty: 1, unitPrice: 555_000 }], 0, 555_000);

    // Kas: saldo awal April, pembayaran, pengeluaran (+ satu dibatalkan), gaji, transfer, pembelian (bukan beban).
    await db.cashEntry.createMany({
      data: [
        { accountId: ids.kas, date: at("2031-04-15"), direction: "IN", amount: 1_000_000, kind: "ADJUSTMENT" },
        { accountId: ids.kas, date: at("2031-05-10"), direction: "IN", amount: 380_000, kind: "PAYMENT" },
        { accountId: ids.bank, date: at("2031-05-20"), direction: "IN", amount: 40_000, kind: "PAYMENT" },
        { accountId: ids.bank, date: at("2031-05-30"), direction: "OUT", amount: 150_000, kind: "PAYROLL" },
        { accountId: ids.kas, date: at("2031-05-25"), direction: "OUT", amount: 300_000, kind: "TRANSFER", refId: `${P}_trf` },
        { accountId: ids.bank, date: at("2031-05-25"), direction: "IN", amount: 300_000, kind: "TRANSFER", refId: `${P}_trf` },
        { accountId: ids.kas, date: at("2031-05-26"), direction: "OUT", amount: 70_000, kind: "PURCHASE" },
      ],
    });
    for (const [n, amount, voided] of [
      [1, 50_000, false],
      [2, 25_000, true],
    ] as const) {
      const e = await db.expense.create({ data: { id: `${P}_exp${n}`, date: at("2031-05-15"), categoryId: ids.ecat, accountId: ids.kas, amount, voidedAt: voided ? at("2031-05-16") : null } });
      await db.cashEntry.create({ data: { accountId: ids.kas, date: e.date, direction: "OUT", amount, kind: "EXPENSE", refId: e.id } });
      if (voided) await db.cashEntry.create({ data: { accountId: ids.kas, date: e.date, direction: "IN", amount, kind: "ADJUSTMENT", refId: e.id } });
    }
  }, 60_000);

  afterAll(async () => {
    if (!db) return;
    await cleanup();
    await db.$disconnect();
  });

  it("laba rugi periode terisolasi sesuai hitungan tangan", async () => {
    const pl = await fin.profitLossReport(owner, may);
    expect(pl.labor).toBe(300_000);
    expect(pl.parts).toBe(200_000);
    expect(pl.invoiceDeductions).toBe(20_000);
    expect(pl.revenue).toBe(480_000);
    expect(pl.cogs).toBe(120_000);
    expect(pl.grossProfit).toBe(360_000);
    expect(pl.expenses).toBe(50_000);
    expect(pl.payroll).toBe(150_000);
    expect(pl.netProfit).toBe(160_000);
    expect(pl.invoiceCount).toBe(2);
  });

  it("arus kas per akun: pembelian & transfer tampil di kas, tidak di laba rugi", async () => {
    const flow = await fin.cashFlowReport(owner, may);
    const kas = flow.accounts.find((a) => a.id === ids.kas)!;
    const bank = flow.accounts.find((a) => a.id === ids.bank)!;
    expect(kas.opening).toBe(1_000_000);
    expect(kas.inflow).toBe(380_000 + 25_000);
    expect(kas.outflow).toBe(300_000 + 70_000 + 50_000 + 25_000);
    expect(kas.closing).toBe(1_000_000 + 405_000 - 445_000);
    expect(bank.closing).toBe(40_000 + 300_000 - 150_000);
  });

  it("bulanan & analitik memakai angka yang sama", async () => {
    const months = await fin.monthlyFinance(owner, may);
    expect(months).toHaveLength(1);
    expect(months[0]).toMatchObject({ revenue: 480_000, cogs: 120_000, opex: 200_000, netProfit: 160_000, invoices: 2 });
    const f = await ana.financialStats(owner, may);
    expect(f.margins.find((m) => m.name === "Kategori uji F5")).toMatchObject({ sales: 200_000, cogs: 120_000, margin: 40 });
    const o = await ana.operationalStats(admin, may);
    expect(o.arrival).toMatchObject({ arrived: 1, noShow: 1, rate: 50 });
    expect(o.stages.n).toBeGreaterThanOrEqual(1);
  });

  it("seluruh DB: laporan = hitungan JS independen", async () => {
    const period = { from: "2020-01-01", to: "2032-01-01" };
    const range = { gte: new Date("2019-12-31T17:00:00Z"), lt: new Date("2031-12-31T17:00:00Z") };
    const invoices = await db.invoice.findMany({ where: { status: { in: ["PAID", "PARTIAL"] }, issuedAt: range }, select: { discount: true, pointsValue: true, items: { select: { kind: true, qty: true, unitPrice: true, discount: true, unitCostSnapshot: true } } } });
    const revenue = invoices.reduce((s, i) => s + i.items.reduce((t, it) => t + it.qty * it.unitPrice - it.discount, 0) - i.discount - i.pointsValue, 0);
    const cogs = invoices.reduce((s, i) => s + i.items.filter((it) => it.kind === "PART").reduce((t, it) => t + it.qty * (it.unitCostSnapshot ?? 0), 0), 0);
    const expenses = (await db.expense.findMany({ where: { voidedAt: null, date: range }, select: { amount: true } })).reduce((s, e) => s + e.amount, 0);
    const payroll = (await db.cashEntry.findMany({ where: { kind: "PAYROLL", date: range }, select: { amount: true, direction: true } })).reduce((s, e) => s + (e.direction === "OUT" ? e.amount : -e.amount), 0);
    const pl = await fin.profitLossReport(owner, period);
    expect(pl.revenue).toBe(revenue);
    expect(pl.cogs).toBe(cogs);
    expect(pl.netProfit).toBe(revenue - cogs - expenses - payroll);

    const balances = await fin.accountBalances(owner);
    const entries = await db.cashEntry.findMany({ select: { accountId: true, amount: true, direction: true } });
    for (const a of balances) {
      expect(a.balance).toBe(entries.filter((e) => e.accountId === a.id).reduce((s, e) => s + (e.direction === "IN" ? e.amount : -e.amount), 0));
    }

    const open = await db.invoice.findMany({ where: { status: { in: ["UNPAID", "PARTIAL"] }, issuedAt: { not: null } }, select: { total: true, paidTotal: true } });
    expect((await fin.receivablesReport(owner)).total).toBe(open.reduce((s, i) => s + i.total - i.paidTotal, 0));

    const wos = await db.workOrder.count({ where: { status: { not: "CANCELLED" }, createdAt: range } });
    expect((await ana.operationalStats(owner, period)).units.total).toBe(wos);
  });

  it("ADMIN ditolak di server untuk semua laporan keuangan", async () => {
    await expect(fin.profitLossReport(admin, may)).rejects.toThrow();
    await expect(fin.cashFlowReport(admin, may)).rejects.toThrow();
    await expect(fin.receivablesReport(admin)).rejects.toThrow();
    await expect(fin.accountBalances(admin)).rejects.toThrow();
    await expect(ana.financialStats(admin, may)).rejects.toThrow();
  });
});
