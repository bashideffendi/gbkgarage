import { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { wibToUtc } from "@/lib/date";
import { assertCan, type AuthUser } from "@/lib/rbac";
import { agingBucket, monthsIn, profitLoss, type AgingKey, type DateKey, type Period } from "./service";

// Laporan keuangan 🔒 (SPEC 6.11). Semua fungsi mewajibkan finance.read (OWNER), dicek di server.

export function periodBounds(p: { from: DateKey; to: DateKey }) {
  return { gte: wibToUtc(p.from, "00:00"), lt: wibToUtc(p.to, "00:00") };
}

const REVENUE_STATUSES = ["PAID", "PARTIAL"] as const;

type SalesRow = { kind: string; sales: bigint | null; cogs: bigint | null };

/** Laba rugi periode: pendapatan nota PAID/PARTIAL per tanggal terbit, HPP dari snapshot, beban = pengeluaran + gaji. */
export async function profitLossReport(user: AuthUser, period: Pick<Period, "from" | "to">) {
  assertCan(user, "finance.read");
  const range = periodBounds(period);
  const [sales, deductions, expenses, categories, payroll] = await Promise.all([
    db.$queryRaw<SalesRow[]>(Prisma.sql`
      SELECT ii.kind::text AS kind,
             SUM(ii.qty * ii."unitPrice" - ii.discount) AS sales,
             SUM(CASE WHEN ii.kind = 'PART' THEN ii.qty * COALESCE(ii."unitCostSnapshot", 0) ELSE 0 END) AS cogs
      FROM invoice_item ii JOIN invoice i ON i.id = ii."invoiceId"
      WHERE i.status IN ('PAID', 'PARTIAL') AND i."issuedAt" >= ${range.gte} AND i."issuedAt" < ${range.lt}
      GROUP BY ii.kind`),
    db.invoice.aggregate({ where: { status: { in: [...REVENUE_STATUSES] }, issuedAt: range }, _sum: { discount: true, pointsValue: true, total: true }, _count: true }),
    db.expense.groupBy({ by: ["categoryId"], where: { voidedAt: null, date: range }, _sum: { amount: true } }),
    db.expenseCategory.findMany({ select: { id: true, name: true } }),
    db.cashEntry.groupBy({ by: ["direction"], where: { kind: "PAYROLL", date: range }, _sum: { amount: true } }),
  ]);
  const by = (k: string) => Number(sales.find((s) => s.kind === k)?.sales ?? 0);
  const catName = new Map(categories.map((c) => [c.id, c.name]));
  const payOut = payroll.find((p) => p.direction === "OUT")?._sum.amount ?? 0;
  const payIn = payroll.find((p) => p.direction === "IN")?._sum.amount ?? 0;
  const pl = profitLoss({
    labor: by("LABOR"),
    parts: by("PART"),
    shipping: by("SHIPPING"),
    other: sales.filter((s) => !["LABOR", "PART", "SHIPPING"].includes(s.kind)).reduce((n, s) => n + Number(s.sales ?? 0), 0),
    invoiceDeductions: (deductions._sum.discount ?? 0) + (deductions._sum.pointsValue ?? 0),
    cogs: sales.reduce((n, s) => n + Number(s.cogs ?? 0), 0),
    expensesByCategory: expenses
      .map((e) => ({ name: catName.get(e.categoryId) ?? "Lainnya", amount: e._sum.amount ?? 0 }))
      .sort((a, b) => b.amount - a.amount),
    payroll: payOut - payIn,
  });
  return { ...pl, invoiceCount: deductions._count, invoiceTotal: deductions._sum.total ?? 0 };
}
export type ProfitLossReport = Awaited<ReturnType<typeof profitLossReport>>;

/** Pendapatan, HPP, beban per bulan (untuk grafik). Satu query per sumber, dikelompokkan di SQL. */
export async function monthlyFinance(user: AuthUser, period: Pick<Period, "from" | "to">) {
  assertCan(user, "finance.read");
  const range = periodBounds(period);
  const tz = "Asia/Jakarta";
  const [rev, cogs, exp, pay] = await Promise.all([
    db.$queryRaw<Array<{ m: string; v: bigint; n: bigint }>>(Prisma.sql`
      SELECT to_char(date_trunc('month', i."issuedAt" AT TIME ZONE 'UTC' AT TIME ZONE ${tz}), 'YYYY-MM-DD') AS m, SUM(i.total) AS v, COUNT(*) AS n
      FROM invoice i WHERE i.status IN ('PAID','PARTIAL') AND i."issuedAt" >= ${range.gte} AND i."issuedAt" < ${range.lt} GROUP BY 1`),
    db.$queryRaw<Array<{ m: string; v: bigint }>>(Prisma.sql`
      SELECT to_char(date_trunc('month', i."issuedAt" AT TIME ZONE 'UTC' AT TIME ZONE ${tz}), 'YYYY-MM-DD') AS m, SUM(ii.qty * COALESCE(ii."unitCostSnapshot", 0)) AS v
      FROM invoice_item ii JOIN invoice i ON i.id = ii."invoiceId"
      WHERE ii.kind = 'PART' AND i.status IN ('PAID','PARTIAL') AND i."issuedAt" >= ${range.gte} AND i."issuedAt" < ${range.lt} GROUP BY 1`),
    db.$queryRaw<Array<{ m: string; v: bigint }>>(Prisma.sql`
      SELECT to_char(date_trunc('month', e.date AT TIME ZONE 'UTC' AT TIME ZONE ${tz}), 'YYYY-MM-DD') AS m, SUM(e.amount) AS v
      FROM expense e WHERE e."voidedAt" IS NULL AND e.date >= ${range.gte} AND e.date < ${range.lt} GROUP BY 1`),
    db.$queryRaw<Array<{ m: string; v: bigint }>>(Prisma.sql`
      SELECT to_char(date_trunc('month', c.date AT TIME ZONE 'UTC' AT TIME ZONE ${tz}), 'YYYY-MM-DD') AS m,
             SUM(CASE WHEN c.direction = 'OUT' THEN c.amount ELSE -c.amount END) AS v
      FROM cash_entry c WHERE c.kind = 'PAYROLL' AND c.date >= ${range.gte} AND c.date < ${range.lt} GROUP BY 1`),
  ]);
  const get = (rows: Array<{ m: string; v: bigint }>, m: string) => Number(rows.find((r) => r.m === m)?.v ?? 0);
  return monthsIn({ key: "", label: "", ...period }).map((m) => {
    const revenue = get(rev, m);
    const hpp = get(cogs, m);
    const opex = get(exp, m) + get(pay, m);
    return { month: m, revenue, cogs: hpp, grossProfit: revenue - hpp, opex, netProfit: revenue - hpp - opex, invoices: Number(rev.find((r) => r.m === m)?.n ?? 0) };
  });
}

/** Arus kas per akun: saldo awal, masuk/keluar per jenis, saldo akhir. */
export async function cashFlowReport(user: AuthUser, period: Pick<Period, "from" | "to">) {
  assertCan(user, "finance.read");
  const range = periodBounds(period);
  const [accounts, before, during] = await Promise.all([
    db.cashAccount.findMany({ orderBy: [{ active: "desc" }, { sortOrder: "asc" }], select: { id: true, name: true, kind: true, accountNumber: true, active: true } }),
    db.cashEntry.groupBy({ by: ["accountId", "direction"], where: { date: { lt: range.gte } }, _sum: { amount: true } }),
    db.cashEntry.groupBy({ by: ["accountId", "direction", "kind"], where: { date: range }, _sum: { amount: true } }),
  ]);
  const rows = accounts.map((a) => {
    const sum = (rows: typeof before, dir: "IN" | "OUT") => rows.filter((r) => r.accountId === a.id && r.direction === dir).reduce((n, r) => n + (r._sum.amount ?? 0), 0);
    const opening = sum(before, "IN") - sum(before, "OUT");
    const mine = during.filter((r) => r.accountId === a.id);
    const inflow = mine.filter((r) => r.direction === "IN").reduce((n, r) => n + (r._sum.amount ?? 0), 0);
    const outflow = mine.filter((r) => r.direction === "OUT").reduce((n, r) => n + (r._sum.amount ?? 0), 0);
    const byKind = mine.map((r) => ({ kind: r.kind, direction: r.direction, amount: r._sum.amount ?? 0 })).sort((x, y) => y.amount - x.amount);
    return { ...a, opening, inflow, outflow, closing: opening + inflow - outflow, byKind };
  });
  const kinds = new Map<string, { kind: string; inflow: number; outflow: number }>();
  for (const r of during) {
    const k = kinds.get(r.kind) ?? { kind: r.kind, inflow: 0, outflow: 0 };
    if (r.direction === "IN") k.inflow += r._sum.amount ?? 0;
    else k.outflow += r._sum.amount ?? 0;
    kinds.set(r.kind, k);
  }
  return {
    accounts: rows.filter((r) => r.active || r.opening !== 0 || r.inflow !== 0 || r.outflow !== 0),
    byKind: [...kinds.values()],
    totals: rows.reduce((t, r) => ({ opening: t.opening + r.opening, inflow: t.inflow + r.inflow, outflow: t.outflow + r.outflow, closing: t.closing + r.closing }), { opening: 0, inflow: 0, outflow: 0, closing: 0 }),
  };
}

/** Saldo semua akun saat ini. */
export async function accountBalances(user: AuthUser) {
  assertCan(user, "finance.read");
  const [accounts, sums] = await Promise.all([
    db.cashAccount.findMany({ orderBy: [{ active: "desc" }, { sortOrder: "asc" }], select: { id: true, name: true, kind: true, accountNumber: true, active: true, _count: { select: { entries: true } } } }),
    db.cashEntry.groupBy({ by: ["accountId", "direction"], _sum: { amount: true } }),
  ]);
  return accounts.map((a) => {
    const v = (d: "IN" | "OUT") => sums.find((s) => s.accountId === a.id && s.direction === d)?._sum.amount ?? 0;
    return { ...a, balance: v("IN") - v("OUT") };
  });
}

/** Piutang: nota terbit yang belum lunas, dengan umur. */
export async function receivablesReport(user: AuthUser, now = new Date()) {
  assertCan(user, "finance.read");
  const rows = await db.invoice.findMany({
    where: { status: { in: ["UNPAID", "PARTIAL"] }, issuedAt: { not: null } },
    orderBy: { issuedAt: "asc" },
    take: 500,
    select: {
      id: true,
      code: true,
      source: true,
      total: true,
      paidTotal: true,
      issuedAt: true,
      customer: { select: { id: true, name: true, phone: true } },
      workOrder: { select: { vehicle: { select: { plate: true } }, pickedUpUnpaid: true } },
      order: { select: { code: true, status: true } },
    },
  });
  const items = rows.map((r) => ({ ...r, remaining: r.total - r.paidTotal, bucket: agingBucket(r.issuedAt!, now) }));
  const buckets = new Map<AgingKey, { count: number; amount: number }>();
  for (const i of items) {
    const b = buckets.get(i.bucket) ?? { count: 0, amount: 0 };
    b.count++;
    b.amount += i.remaining;
    buckets.set(i.bucket, b);
  }
  return { items, buckets, total: items.reduce((s, i) => s + i.remaining, 0) };
}

export async function listExpenses(user: AuthUser, period: Pick<Period, "from" | "to">, opts: { categoryId?: string } = {}) {
  assertCan(user, "finance.read");
  return db.expense.findMany({
    where: { date: periodBounds(period), ...(opts.categoryId ? { categoryId: opts.categoryId } : {}) },
    orderBy: [{ date: "desc" }, { createdAt: "desc" }],
    take: 300,
    select: { id: true, date: true, amount: true, note: true, voidedAt: true, voidReason: true, category: { select: { id: true, name: true } }, account: { select: { name: true } } },
  });
}

export async function listExpenseCategories(user: AuthUser) {
  assertCan(user, "finance.read");
  return db.expenseCategory.findMany({ orderBy: [{ active: "desc" }, { sortOrder: "asc" }, { name: "asc" }], select: { id: true, name: true, active: true, _count: { select: { expenses: true } } } });
}

/** Mutasi kas terbaru (buku kas), opsional per akun. */
export async function listCashEntries(user: AuthUser, period: Pick<Period, "from" | "to">, opts: { accountId?: string; take?: number } = {}) {
  assertCan(user, "finance.read");
  return db.cashEntry.findMany({
    where: { date: periodBounds(period), ...(opts.accountId ? { accountId: opts.accountId } : {}) },
    orderBy: { date: "desc" },
    take: opts.take ?? 5000,
    select: { id: true, date: true, direction: true, amount: true, kind: true, note: true, account: { select: { name: true } } },
  });
}

/** Omzet & laba kotor hari ini untuk Hari Ini versi OWNER. */
export async function todayFinance(user: AuthUser, today: DateKey, tomorrow: DateKey) {
  assertCan(user, "finance.read");
  const pl = await profitLossReport(user, { from: today, to: tomorrow });
  const range = periodBounds({ from: today, to: tomorrow });
  const cashIn = await db.cashEntry.aggregate({ where: { kind: "PAYMENT", direction: "IN", date: range }, _sum: { amount: true } });
  return { revenue: pl.revenue, grossProfit: pl.grossProfit, invoices: pl.invoiceCount, cashIn: cashIn._sum.amount ?? 0 };
}
