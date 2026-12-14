// Logika keuangan yang murni (SPEC 6.11). Diuji di tests/unit/finance-service.test.ts.
// Periode memakai tanggal WIB "YYYY-MM-DD"; batas `to` eksklusif.

export type DateKey = string;
export type Period = { key: string; label: string; from: DateKey; to: DateKey };

const KEY = /^\d{4}-\d{2}-\d{2}$/;

export function isDateKey(v: unknown): v is DateKey {
  if (typeof v !== "string" || !KEY.test(v)) return false;
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
}

export function addDays(key: DateKey, n: number): DateKey {
  const d = new Date(`${key}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function addMonths(key: DateKey, n: number): DateKey {
  const [y, m] = key.split("-").map(Number) as [number, number];
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return d.toISOString().slice(0, 10);
}

export function monthStart(key: DateKey): DateKey {
  return `${key.slice(0, 7)}-01`;
}

export function daysBetween(from: DateKey, to: DateKey): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
export function monthLabel(key: DateKey): string {
  return `${MONTHS[Number(key.slice(5, 7)) - 1]} ${key.slice(2, 4)}`;
}
function dayLabel(key: DateKey): string {
  return `${Number(key.slice(8, 10))} ${MONTHS[Number(key.slice(5, 7)) - 1]} ${key.slice(0, 4)}`;
}

export const PERIOD_PRESETS = [
  { key: "hari-ini", label: "Hari ini" },
  { key: "7-hari", label: "7 hari" },
  { key: "bulan-ini", label: "Bulan ini" },
  { key: "bulan-lalu", label: "Bulan lalu" },
  { key: "3-bulan", label: "3 bulan" },
  { key: "12-bulan", label: "12 bulan" },
  { key: "tahun-ini", label: "Tahun ini" },
] as const;

/** Periode dari query string. Tidak dikenal → bulan ini. `today` = tanggal WIB hari ini. */
export function resolvePeriod(input: { p?: string; dari?: string; sampai?: string }, today: DateKey): Period {
  if (isDateKey(input.dari) && isDateKey(input.sampai) && input.dari <= input.sampai && daysBetween(input.dari, input.sampai) <= 731) {
    return { key: "custom", label: input.dari === input.sampai ? dayLabel(input.dari) : `${dayLabel(input.dari)} – ${dayLabel(input.sampai)}`, from: input.dari, to: addDays(input.sampai, 1) };
  }
  const tomorrow = addDays(today, 1);
  switch (input.p) {
    case "hari-ini":
      return { key: "hari-ini", label: "Hari ini", from: today, to: tomorrow };
    case "7-hari":
      return { key: "7-hari", label: "7 hari terakhir", from: addDays(today, -6), to: tomorrow };
    case "bulan-lalu": {
      const from = addMonths(today, -1);
      return { key: "bulan-lalu", label: monthLabel(from), from, to: monthStart(today) };
    }
    case "3-bulan":
      return { key: "3-bulan", label: "3 bulan terakhir", from: addMonths(today, -2), to: tomorrow };
    case "12-bulan":
      return { key: "12-bulan", label: "12 bulan terakhir", from: addMonths(today, -11), to: tomorrow };
    case "tahun-ini":
      return { key: "tahun-ini", label: `Tahun ${today.slice(0, 4)}`, from: `${today.slice(0, 4)}-01-01`, to: tomorrow };
    default:
      return { key: "bulan-ini", label: monthLabel(today), from: monthStart(today), to: tomorrow };
  }
}

/**
 * Periode pembanding: periode sebelumnya dengan panjang sama.
 * Periode yang mulai tanggal 1 dibandingkan dengan bulan sebelumnya sampai tanggal yang sama (bulan berjalan vs bulan lalu).
 */
export function previousPeriod(p: Period): Period {
  const len = daysBetween(p.from, p.to);
  // Bulan penuh → bulan penuh sebelumnya; 12 bulan → 12 bulan sebelumnya.
  if (p.from.endsWith("-01") && p.to.endsWith("-01")) {
    const months = monthsIn(p).length;
    return { key: "prev", label: "periode sebelumnya", from: addMonths(p.from, -months), to: p.from };
  }
  if (p.from.endsWith("-01") && len <= 31) {
    const from = addMonths(p.from, -1);
    const nextStart = p.from;
    const to = addDays(from, len) > nextStart ? nextStart : addDays(from, len);
    return { key: "prev", label: "periode sebelumnya", from, to };
  }
  return { key: "prev", label: "periode sebelumnya", from: addDays(p.from, -len), to: p.from };
}

/** Bulan-bulan (awal bulan) yang tersentuh periode, untuk grafik per bulan. */
export function monthsIn(p: Period): DateKey[] {
  const out: DateKey[] = [];
  for (let m = monthStart(p.from); m < p.to; m = addMonths(m, 1)) out.push(m);
  return out;
}

export type Delta = { diff: number; pct: number | null; dir: "up" | "down" | "flat" };
export function delta(current: number, previous: number): Delta {
  const diff = current - previous;
  return { diff, pct: previous === 0 ? null : Math.round((diff / Math.abs(previous)) * 1000) / 10, dir: diff > 0 ? "up" : diff < 0 ? "down" : "flat" };
}

export type ProfitLossInput = {
  /** Penjualan kotor per jenis baris (qty × harga − diskon baris). */
  labor: number;
  parts: number;
  shipping: number;
  other: number;
  /** Diskon nota + nilai tukar poin. */
  invoiceDeductions: number;
  /** Σ qty × unitCostSnapshot baris part. */
  cogs: number;
  expensesByCategory: Array<{ name: string; amount: number }>;
  payroll: number;
};

export function profitLoss(i: ProfitLossInput) {
  const grossSales = i.labor + i.parts + i.shipping + i.other;
  const revenue = grossSales - i.invoiceDeductions;
  const grossProfit = revenue - i.cogs;
  const expenses = i.expensesByCategory.reduce((s, e) => s + e.amount, 0);
  const opex = expenses + i.payroll;
  const netProfit = grossProfit - opex;
  return {
    ...i,
    grossSales,
    revenue,
    grossProfit,
    expenses,
    opex,
    netProfit,
    grossMargin: revenue === 0 ? null : Math.round((grossProfit / revenue) * 1000) / 10,
    netMargin: revenue === 0 ? null : Math.round((netProfit / revenue) * 1000) / 10,
  };
}
export type ProfitLoss = ReturnType<typeof profitLoss>;

export const AGING_BUCKETS = [
  { key: "0-7", label: "0–7 hari", max: 7 },
  { key: "8-30", label: "8–30 hari", max: 30 },
  { key: "31-60", label: "31–60 hari", max: 60 },
  { key: "60+", label: "> 60 hari", max: Infinity },
] as const;
export type AgingKey = (typeof AGING_BUCKETS)[number]["key"];

export function agingBucket(issuedAt: Date, now: Date): AgingKey {
  const days = Math.floor((now.getTime() - issuedAt.getTime()) / 86_400_000);
  return AGING_BUCKETS.find((b) => days <= b.max)!.key;
}

/** CSV untuk Excel Indonesia: pemisah titik koma, BOM UTF-8, kutip bila perlu. Angka ditulis polos (rupiah bulat). */
export function toCsv(rows: Array<Array<string | number | null | undefined>>): string {
  const cell = (v: string | number | null | undefined) => {
    if (v === null || v === undefined) return "";
    const s = String(v);
    // Cegah formula injection saat dibuka di spreadsheet.
    const safe = /^[=+\-@\t\r]/.test(s) && typeof v !== "number" ? `'${s}` : s;
    return /[";\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
  };
  return "﻿" + rows.map((r) => r.map(cell).join(";")).join("\r\n") + "\r\n";
}

export const CASH_KIND_LABEL = {
  PAYMENT: "Pembayaran nota",
  EXPENSE: "Pengeluaran",
  PURCHASE: "Pembelian stok",
  TRANSFER: "Transfer antar akun",
  PAYROLL: "Gaji",
  REFUND: "Pengembalian dana",
  ADJUSTMENT: "Penyesuaian saldo",
} as const;
