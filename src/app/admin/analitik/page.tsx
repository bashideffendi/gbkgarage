import { ChartNoAxesColumnIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { RevenueChart, UnitsChart } from "@/components/admin/charts";
import { Kpi, PeriodPicker } from "@/components/admin/finance/period";
import { Forbidden } from "@/components/admin/forbidden";
import { PageHeader } from "@/components/admin/page-header";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { wibDateKey } from "@/lib/date";
import { formatRupiah } from "@/lib/money";
import { can } from "@/lib/rbac";
import { requireUser } from "@/lib/session";
import { cn } from "@/lib/utils";
import { financialStats, operationalStats } from "@/modules/analytics/queries";
import { monthlyFinance, profitLossReport, receivablesReport } from "@/modules/finance/queries";
import { delta, previousPeriod, resolvePeriod, type Period } from "@/modules/finance/service";

export const metadata: Metadata = { title: "Analitik" };

type Props = { searchParams: Promise<{ t?: string; p?: string; dari?: string; sampai?: string }> };

const pct = (v: number | null) => (v === null ? "—" : `${v.toLocaleString("id-ID")}%`);
const hours = (v: number | null) => {
  if (v === null) return "—";
  if (v < 1) return `${Math.round(v * 60)} mnt`;
  if (v < 48) return `${v.toLocaleString("id-ID", { maximumFractionDigits: 1 })} jam`;
  return `${(v / 24).toLocaleString("id-ID", { maximumFractionDigits: 1 })} hari`;
};
const signedNum = (n: number, unit = "") => `${n > 0 ? "+" : n < 0 ? "−" : ""}${Math.abs(n).toLocaleString("id-ID", { maximumFractionDigits: 1 })}${unit}`;
const signedRp = (n: number) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${formatRupiah(Math.abs(n))}`;

export default async function AnalyticsPage({ searchParams }: Props) {
  const user = await requireUser("/admin/analitik");
  if (!can(user.role, "analytics.read")) return <Forbidden description="Analitik untuk Pemilik dan Admin." />;
  const params = await searchParams;
  const canFinance = can(user.role, "finance.read");
  const tab = params.t === "keuangan" && canFinance ? "keuangan" : "operasional";
  const today = wibDateKey(new Date());
  // Analitik default 12 bulan terakhir supaya tren terlihat.
  const period = resolvePeriod({ ...params, p: params.p ?? (params.dari ? undefined : "12-bulan") }, today);
  const prev = previousPeriod(period);
  const periodQuery = new URLSearchParams(Object.entries({ p: params.p, dari: params.dari, sampai: params.sampai }).filter((e): e is [string, string] => !!e[1])).toString();
  const tabHref = (t: string) => {
    const q = new URLSearchParams(periodQuery);
    if (t !== "operasional") q.set("t", t);
    const s = q.toString();
    return `/admin/analitik${s ? `?${s}` : ""}`;
  };

  return (
    <div className="space-y-5">
      <PageHeader title="Analitik" description={`Periode: ${period.label} · dibandingkan ${prev.label}`} />
      {canFinance ? (
        <nav aria-label="Jenis analitik" className="flex gap-1 border-b">
          {[
            { key: "operasional", label: "Operasional" },
            { key: "keuangan", label: "Keuangan" },
          ].map((t) => (
            <Link
              key={t.key}
              href={tabHref(t.key)}
              aria-current={tab === t.key ? "page" : undefined}
              className={cn("-mb-px border-b-2 px-3 py-2 text-sm", tab === t.key ? "border-primary font-medium" : "border-transparent text-muted-foreground hover:text-foreground")}
            >
              {t.label}
            </Link>
          ))}
        </nav>
      ) : null}
      <PeriodPicker base="/admin/analitik" period={period} extra={{ t: tab === "keuangan" ? "keuangan" : undefined }} />
      {tab === "operasional" ? <Operational period={period} prev={prev} /> : <Financial period={period} prev={prev} />}
    </div>
  );

  async function Operational({ period, prev }: { period: Period; prev: Period }) {
    const [s, b] = await Promise.all([operationalStats(user, period), operationalStats(user, prev)]);
    const units = delta(s.units.total, b.units.total);
    const arrival = s.arrival.rate !== null && b.arrival.rate !== null ? delta(s.arrival.rate, b.arrival.rate) : undefined;
    const approval = s.approval.rate !== null && b.approval.rate !== null ? delta(s.approval.rate, b.approval.rate) : undefined;
    const newCust = delta(s.customers.fresh, b.customers.fresh);
    if (s.units.total === 0 && s.arrival.n === 0 && s.approval.n === 0) {
      return (
        <Empty className="border bg-card">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <ChartNoAxesColumnIcon />
            </EmptyMedia>
            <EmptyTitle>Belum ada data di periode ini</EmptyTitle>
            <EmptyDescription>Analitik terisi otomatis dari booking dan work order. Coba pilih periode yang lebih panjang.</EmptyDescription>
          </EmptyHeader>
        </Empty>
      );
    }
    return (
      <div className="space-y-6">
        <dl className="grid grid-cols-2 gap-3 lg:grid-cols-3">
          <Kpi label="Unit masuk" value={s.units.total.toLocaleString("id-ID")} delta={units} deltaText={signedNum(units.diff)} hint={`${s.units.booking} booking · ${s.units.walkin} walk-in`} />
          <Kpi label="Tingkat kedatangan booking" value={pct(s.arrival.rate)} delta={arrival} deltaText={arrival ? signedNum(arrival.diff, " poin") : undefined} hint={`n = ${s.arrival.n} booking · ${s.arrival.noShow} tidak datang`} />
          <Kpi label="Item estimasi disetujui" value={pct(s.approval.rate)} delta={approval} deltaText={approval ? signedNum(approval.diff, " poin") : undefined} hint={`n = ${s.approval.n} item`} />
          <Kpi label="Pelanggan baru" value={s.customers.fresh.toLocaleString("id-ID")} delta={newCust} deltaText={signedNum(newCust.diff)} hint={`${s.customers.returning} pelanggan kembali`} />
          <Kpi label="Rata-rata rating" value={s.rating.average === null ? "—" : `${s.rating.average.toLocaleString("id-ID", { minimumFractionDigits: 1 })} / 5`} hint={`n = ${s.rating.n} ulasan`} />
          <Kpi label="Pengingat jadi servis" value={pct(s.reminders.rate)} hint={`${s.reminders.booked} dari ${s.reminders.sent} pengingat terkirim`} />
        </dl>
        <section aria-labelledby="unit" className="space-y-2 rounded-md border bg-card p-3 sm:p-4">
          <ChartHeading id="unit" title="Unit masuk per bulan" n={`n = ${s.units.total} WO`} />
          <UnitsChart data={s.units.months} />
        </section>
        <section aria-labelledby="tahap" className="space-y-2">
          <ChartHeading id="tahap" title="Rata-rata waktu per tahap" n={`n = ${s.stages.n} WO selesai`} />
          <dl className="grid grid-cols-3 gap-3">
            {[
              { label: "Antre → mulai dikerjakan", value: s.stages.queue },
              { label: "Dikerjakan → siap diambil", value: s.stages.work },
              { label: "Siap → diambil", value: s.stages.pickup },
            ].map((x) => (
              <div key={x.label} className="rounded-md border bg-card p-3">
                <dt className="text-[12px] text-muted-foreground">{x.label}</dt>
                <dd className="mt-1 text-lg font-semibold tabular">{hours(x.value)}</dd>
              </div>
            ))}
          </dl>
        </section>
        <div className="grid gap-6 lg:grid-cols-2">
          <TopList id="jasa" title="Jasa terbanyak" unit="kali" rows={s.topServices} empty="Belum ada jasa di nota lunas." />
          <TopList id="part" title="Part terlaris" unit="pcs" rows={s.topParts} empty="Belum ada part terjual." />
        </div>
        <p className="text-[12px] text-muted-foreground">Rata-rata rating ulasan tampil di sini setelah fitur ulasan aktif.</p>
      </div>
    );
  }

  async function Financial({ period, prev }: { period: Period; prev: Period }) {
    const [pl, before, months, f, recv] = await Promise.all([
      profitLossReport(user, period),
      profitLossReport(user, prev),
      monthlyFinance(user, period),
      financialStats(user, period),
      receivablesReport(user),
    ]);
    const avg = pl.invoiceCount ? Math.round(pl.revenue / pl.invoiceCount) : 0;
    const avgPrev = before.invoiceCount ? Math.round(before.revenue / before.invoiceCount) : 0;
    const k = [
      { label: "Omzet", v: pl.revenue, p: before.revenue, hint: `n = ${pl.invoiceCount} nota` },
      { label: "Laba kotor", v: pl.grossProfit, p: before.grossProfit, hint: pl.grossMargin !== null ? `Margin ${pct(pl.grossMargin)}` : undefined },
      { label: "Laba bersih", v: pl.netProfit, p: before.netProfit, hint: pl.netMargin !== null ? `Margin ${pct(pl.netMargin)}` : undefined },
      { label: "Nilai nota rata-rata", v: avg, p: avgPrev },
    ];
    return (
      <div className="space-y-6">
        <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {k.map((x) => {
            const d = delta(x.v, x.p);
            return <Kpi key={x.label} label={x.label} value={formatRupiah(x.v)} delta={d} deltaText={signedRp(d.diff)} hint={x.hint} />;
          })}
        </dl>
        <section aria-labelledby="omzet" className="space-y-2 rounded-md border bg-card p-3 sm:p-4">
          <ChartHeading id="omzet" title="Omzet dan laba per bulan" n={`n = ${months.reduce((s, m) => s + m.invoices, 0)} nota`} />
          <RevenueChart data={months} />
        </section>
        <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Kpi label="Nilai estimasi disetujui" value={formatRupiah(f.approvalValue.approved)} hint={`dari ${formatRupiah(f.approvalValue.offered)} ditawarkan`} />
          <Kpi label="Piutang berjalan" value={formatRupiah(recv.total)} hint={`${recv.items.length} nota`} />
          <Kpi label="Stok lambat (90 hari)" value={formatRupiah(f.slow.value)} hint={`${f.slow.count} jenis part, nilai modal`} />
          <Kpi label="Beban operasional" value={formatRupiah(pl.opex)} hint={`Gaji ${formatRupiah(pl.payroll)}`} />
        </dl>
        <section aria-labelledby="margin" className="space-y-2">
          <ChartHeading id="margin" title="Margin per kategori part" n={`n = ${f.margins.length} kategori`} />
          {f.margins.length === 0 ? (
            <p className="rounded-md border bg-card px-4 py-6 text-center text-sm text-muted-foreground">Belum ada part terjual di periode ini.</p>
          ) : (
            <div className="overflow-x-auto rounded-md border bg-card">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Kategori</TableHead>
                    <TableHead className="text-right">Penjualan</TableHead>
                    <TableHead className="hidden text-right sm:table-cell">HPP</TableHead>
                    <TableHead className="text-right">Margin</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {f.margins.map((m) => (
                    <TableRow key={m.name}>
                      <TableCell>{m.name}</TableCell>
                      <TableCell className="text-right tabular">{formatRupiah(m.sales)}</TableCell>
                      <TableCell className="hidden text-right tabular sm:table-cell">{formatRupiah(m.cogs)}</TableCell>
                      <TableCell className="text-right tabular">{pct(m.margin)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </section>
        <section aria-labelledby="lambat" className="space-y-2">
          <ChartHeading id="lambat" title="Stok lambat" n="tidak keluar 90 hari terakhir" />
          {f.slow.items.length === 0 ? (
            <p className="rounded-md border bg-card px-4 py-6 text-center text-sm text-muted-foreground">Semua part bergerak dalam 90 hari terakhir.</p>
          ) : (
            <ul className="divide-y rounded-md border bg-card text-sm">
              {f.slow.items.map((p) => (
                <li key={p.id} className="flex flex-wrap items-center gap-x-3 px-4 py-2">
                  <span className="min-w-0 flex-1">
                    {p.name}
                    <span className="block font-mono text-[12px] text-muted-foreground">
                      {p.sku} · {p.onHand} pcs
                    </span>
                  </span>
                  <span className="tabular">{formatRupiah(p.value)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    );
  }
}

function ChartHeading({ id, title, n }: { id: string; title: string; n: string }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-2">
      <h2 id={id} className="text-base font-semibold">
        {title}
      </h2>
      <p className="text-[12px] text-muted-foreground tabular">{n}</p>
    </div>
  );
}

function TopList({ id, title, unit, rows, empty }: { id: string; title: string; unit: string; rows: Array<{ name: string; n: number }>; empty: string }) {
  const max = Math.max(1, ...rows.map((r) => r.n));
  return (
    <section aria-labelledby={id} className="space-y-2">
      <ChartHeading id={id} title={title} n={`n = ${rows.reduce((s, r) => s + r.n, 0)} ${unit}`} />
      {rows.length === 0 ? (
        <p className="rounded-md border bg-card px-4 py-6 text-center text-sm text-muted-foreground">{empty}</p>
      ) : (
        <ol className="space-y-2 rounded-md border bg-card p-3">
          {rows.map((r) => (
            <li key={r.name} className="text-sm">
              <div className="flex justify-between gap-2">
                <span className="min-w-0 truncate">{r.name}</span>
                <span className="shrink-0 tabular text-muted-foreground">
                  {r.n} {unit}
                </span>
              </div>
              <div className="mt-1 h-1.5 rounded-full bg-muted" aria-hidden>
                <div className="h-full rounded-full bg-primary" style={{ width: `${(r.n / max) * 100}%` }} />
              </div>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
