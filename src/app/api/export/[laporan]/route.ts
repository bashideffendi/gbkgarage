import { NextResponse, type NextRequest } from "next/server";
import { formatDateShort, formatDateTime, wibDateKey } from "@/lib/date";
import { can } from "@/lib/rbac";
import { getCurrentUser } from "@/lib/session";
import { cashFlowReport, listCashEntries, listExpenses, profitLossReport, receivablesReport } from "@/modules/finance/queries";
import { AGING_BUCKETS, CASH_KIND_LABEL, resolvePeriod, toCsv } from "@/modules/finance/service";

// Ekspor CSV laporan keuangan 🔒 (SPEC 6.11). Hanya finance.read (OWNER), dicek di server.

const REPORTS = ["laba-rugi", "arus-kas", "piutang", "pengeluaran"] as const;
type Report = (typeof REPORTS)[number];

export async function GET(req: NextRequest, ctx: { params: Promise<{ laporan: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Silakan masuk dulu." }, { status: 401 });
  if (!can(user.role, "finance.read")) return NextResponse.json({ error: "Laporan keuangan hanya untuk Pemilik." }, { status: 403 });
  const { laporan } = await ctx.params;
  if (!REPORTS.includes(laporan as Report)) return NextResponse.json({ error: "Laporan tidak dikenal." }, { status: 404 });
  const sp = req.nextUrl.searchParams;
  const today = wibDateKey(new Date());
  const period = resolvePeriod({ p: sp.get("p") ?? undefined, dari: sp.get("dari") ?? undefined, sampai: sp.get("sampai") ?? undefined }, today);
  const rows = await build(laporan as Report);
  const name = laporan === "piutang" ? `gbk-piutang-${today}.csv` : `gbk-${laporan}-${period.from}-sd-${period.to}.csv`;
  return new NextResponse(toCsv(rows), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${name}"`,
      "Cache-Control": "private, no-store",
    },
  });

  async function build(r: Report): Promise<Array<Array<string | number | null>>> {
    const head: Array<Array<string | number | null>> = [[`GBK Garage — ${r.replace("-", " ")}`], ["Periode", r === "piutang" ? `per ${today}` : period.label], []];
    switch (r) {
      case "laba-rugi": {
        const pl = await profitLossReport(user!, period);
        return [
          ...head,
          ["Pos", "Jumlah (Rp)"],
          ["Pendapatan jasa", pl.labor],
          ["Pendapatan part", pl.parts],
          ["Ongkir", pl.shipping],
          ["Diskon nota & tukar poin", -pl.invoiceDeductions],
          ["Pendapatan", pl.revenue],
          ["HPP part", -pl.cogs],
          ["Laba kotor", pl.grossProfit],
          ...pl.expensesByCategory.map((e) => [`Beban: ${e.name}`, -e.amount]),
          ["Gaji dibayar", -pl.payroll],
          ["Total beban", -pl.opex],
          ["Laba bersih", pl.netProfit],
          [],
          ["Jumlah nota", pl.invoiceCount],
        ];
      }
      case "arus-kas": {
        const [flow, entries] = await Promise.all([cashFlowReport(user!, period), listCashEntries(user!, period)]);
        return [
          ...head,
          ["Akun", "Saldo awal", "Masuk", "Keluar", "Saldo akhir"],
          ...flow.accounts.map((a) => [a.name, a.opening, a.inflow, a.outflow, a.closing]),
          ["Total", flow.totals.opening, flow.totals.inflow, flow.totals.outflow, flow.totals.closing],
          [],
          ["Waktu", "Akun", "Jenis", "Masuk", "Keluar", "Catatan"],
          ...entries.map((e) => [formatDateTime(e.date), e.account.name, CASH_KIND_LABEL[e.kind], e.direction === "IN" ? e.amount : null, e.direction === "OUT" ? e.amount : null, e.note]),
        ];
      }
      case "piutang": {
        const data = await receivablesReport(user!);
        return [
          ...head,
          ["Nota", "Pelanggan", "Plat", "Terbit", "Total", "Dibayar", "Sisa", "Umur"],
          ...data.items.map((i) => [
            i.code,
            i.customer?.name ?? "Pelanggan umum",
            i.workOrder?.vehicle.plate ?? null,
            i.issuedAt ? formatDateShort(i.issuedAt) : null,
            i.total,
            i.paidTotal,
            i.remaining,
            AGING_BUCKETS.find((b) => b.key === i.bucket)?.label ?? i.bucket,
          ]),
          ["Total", null, null, null, null, null, data.total, null],
        ];
      }
      case "pengeluaran": {
        const rows = await listExpenses(user!, period);
        return [
          ...head,
          ["Tanggal", "Kategori", "Akun", "Jumlah", "Catatan", "Status"],
          ...rows.map((e) => [formatDateShort(e.date), e.category.name, e.account.name, e.amount, e.note, e.voidedAt ? `Dibatalkan: ${e.voidReason ?? ""}` : "Aktif"]),
        ];
      }
    }
  }
}
