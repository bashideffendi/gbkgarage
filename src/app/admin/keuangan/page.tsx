import { DownloadIcon, ReceiptTextIcon, WalletIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { RevenueChart } from "@/components/admin/charts";
import { AccountDialog, AdjustBalanceDialog, CategoryDialog, ExpenseDialog, TransferDialog, VoidExpenseButton } from "@/components/admin/finance/finance-forms";
import { Kpi, PeriodPicker } from "@/components/admin/finance/period";
import { Forbidden } from "@/components/admin/forbidden";
import { PageHeader } from "@/components/admin/page-header";
import { Button } from "@/components/ui/button";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { StatusChip } from "@/components/ui/status-chip";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatDateShort, formatDateTime, wibDateKey } from "@/lib/date";
import { formatRupiah } from "@/lib/money";
import { can } from "@/lib/rbac";
import { requireUser } from "@/lib/session";
import { cn } from "@/lib/utils";
import {
  accountBalances,
  cashFlowReport,
  listCashEntries,
  listExpenseCategories,
  listExpenses,
  monthlyFinance,
  profitLossReport,
  receivablesReport,
} from "@/modules/finance/queries";
import { addDays, addMonths, AGING_BUCKETS, CASH_KIND_LABEL, delta, monthStart, previousPeriod, resolvePeriod, type Period } from "@/modules/finance/service";

export const metadata: Metadata = { title: "Keuangan" };

const TABS = [
  { key: "ringkas", label: "Laba rugi" },
  { key: "kas", label: "Arus kas" },
  { key: "piutang", label: "Piutang" },
  { key: "pengeluaran", label: "Pengeluaran" },
  { key: "akun", label: "Akun" },
] as const;
type Tab = (typeof TABS)[number]["key"];

type Props = { searchParams: Promise<{ t?: string; p?: string; dari?: string; sampai?: string; akun?: string; kategori?: string }> };

const signed = (n: number) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${formatRupiah(Math.abs(n))}`;

export default async function FinancePage({ searchParams }: Props) {
  const user = await requireUser("/admin/keuangan");
  if (!can(user.role, "finance.read")) return <Forbidden description="Laporan keuangan hanya untuk Pemilik." />;
  const params = await searchParams;
  const tab: Tab = TABS.find((t) => t.key === params.t)?.key ?? "ringkas";
  const today = wibDateKey(new Date());
  const period = resolvePeriod(params, today);
  const periodQuery = new URLSearchParams(Object.entries({ p: params.p, dari: params.dari, sampai: params.sampai }).filter((e): e is [string, string] => !!e[1])).toString();
  const tabHref = (t: Tab) => {
    const q = new URLSearchParams(periodQuery);
    if (t !== "ringkas") q.set("t", t);
    const s = q.toString();
    return `/admin/keuangan${s ? `?${s}` : ""}`;
  };
  const exportHref = (laporan: string) => `/api/export/${laporan}${periodQuery ? `?${periodQuery}` : ""}`;
  const canWrite = can(user.role, "finance.write");

  return (
    <div className="space-y-5">
      <PageHeader title="Keuangan" description={tab === "ringkas" ? `Periode: ${period.label} · dibandingkan ${previousPeriod(period).label}` : tab === "akun" || tab === "piutang" ? "Posisi saat ini" : `Periode: ${period.label}`} />
      <nav aria-label="Bagian keuangan" className="flex gap-1 overflow-x-auto border-b">
        {TABS.map((t) => (
          <Link
            key={t.key}
            href={tabHref(t.key)}
            aria-current={tab === t.key ? "page" : undefined}
            className={cn("-mb-px shrink-0 border-b-2 px-3 py-2 text-sm", tab === t.key ? "border-primary font-medium" : "border-transparent text-muted-foreground hover:text-foreground")}
          >
            {t.label}
          </Link>
        ))}
      </nav>
      {tab !== "akun" && tab !== "piutang" ? <PeriodPicker base="/admin/keuangan" period={period} extra={{ t: tab === "ringkas" ? undefined : tab }} /> : null}
      {tab === "ringkas" ? <Summary /> : tab === "kas" ? <CashFlow /> : tab === "piutang" ? <Receivables /> : tab === "pengeluaran" ? <Expenses /> : <Accounts />}
    </div>
  );

  function ExportLink({ laporan }: { laporan: string }) {
    return (
      <Button asChild variant="outline" size="sm">
        <a href={exportHref(laporan)} download>
          <DownloadIcon aria-hidden /> Ekspor CSV
        </a>
      </Button>
    );
  }

  async function Summary() {
    const prev = previousPeriod(period);
    // Grafik minimal 6 bulan supaya tren terbaca, walau periode laporannya pendek.
    const sixMonths = addMonths(monthStart(addDays(period.to, -1)), -5);
    const chartFrom = period.from < sixMonths ? period.from : sixMonths;
    const chartPeriod: Period = { key: "chart", label: "", from: chartFrom, to: period.to };
    const [pl, before, months] = await Promise.all([profitLossReport(user, period), profitLossReport(user, prev), monthlyFinance(user, chartPeriod)]);
    const avg = pl.invoiceCount ? Math.round(pl.revenue / pl.invoiceCount) : 0;
    const avgPrev = before.invoiceCount ? Math.round(before.revenue / before.invoiceCount) : 0;
    const vs = `vs ${prev.label}`;
    const kpis = [
      { label: "Omzet", value: pl.revenue, prev: before.revenue },
      { label: "Laba kotor", value: pl.grossProfit, prev: before.grossProfit, hint: pl.grossMargin !== null ? `Margin ${pl.grossMargin.toLocaleString("id-ID")}%` : undefined },
      { label: "Beban", value: pl.opex, prev: before.opex, invert: true },
      { label: "Laba bersih", value: pl.netProfit, prev: before.netProfit, hint: pl.netMargin !== null ? `Margin ${pl.netMargin.toLocaleString("id-ID")}%` : undefined },
    ];
    const empty = pl.invoiceCount === 0 && pl.opex === 0;
    return (
      <div className="space-y-6">
        <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {kpis.map((k) => {
            const d = delta(k.value, k.prev);
            return <Kpi key={k.label} label={k.label} value={formatRupiah(k.value)} delta={d} deltaText={signed(d.diff)} hint={k.hint} invert={k.invert} />;
          })}
        </dl>
        <section aria-labelledby="tren" className="space-y-2 rounded-md border bg-card p-3 sm:p-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="tren" className="text-base font-semibold">
              Tren per bulan
            </h2>
            <p className="text-[12px] text-muted-foreground tabular">
              n = {months.reduce((s, m) => s + m.invoices, 0)} nota lunas/sebagian
            </p>
          </div>
          <RevenueChart data={months} />
        </section>
        <section aria-labelledby="lr" className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="lr" className="text-base font-semibold">
              Laba rugi {period.label}
            </h2>
            <ExportLink laporan="laba-rugi" />
          </div>
          {empty ? (
            <Empty className="border bg-card">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <ReceiptTextIcon />
                </EmptyMedia>
                <EmptyTitle>Belum ada transaksi di periode ini</EmptyTitle>
                <EmptyDescription>Laba rugi terisi dari nota yang sudah dibayar dan pengeluaran yang dicatat. Coba pilih periode lain.</EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : (
            <div className="overflow-hidden rounded-md border bg-card">
              <Table>
                <TableBody>
                  <PlRow label="Jasa" value={pl.labor} indent />
                  <PlRow label="Part" value={pl.parts} indent />
                  {pl.shipping ? <PlRow label="Ongkir" value={pl.shipping} indent /> : null}
                  {pl.invoiceDeductions ? <PlRow label="Diskon nota & tukar poin" value={-pl.invoiceDeductions} indent /> : null}
                  <PlRow label={`Pendapatan (${pl.invoiceCount} nota)`} value={pl.revenue} strong />
                  <PlRow label="HPP part (harga modal saat nota terbit)" value={-pl.cogs} indent />
                  <PlRow label="Laba kotor" value={pl.grossProfit} strong />
                  {pl.expensesByCategory.map((e) => (
                    <PlRow key={e.name} label={e.name} value={-e.amount} indent />
                  ))}
                  {pl.payroll ? <PlRow label="Gaji dibayar" value={-pl.payroll} indent /> : null}
                  <PlRow label="Total beban" value={-pl.opex} strong />
                </TableBody>
                <TableFooter>
                  <TableRow>
                    <TableCell className="font-semibold">Laba bersih</TableCell>
                    <TableCell className={cn("text-right font-semibold tabular", pl.netProfit < 0 && "text-urgent")}>{formatRupiah(pl.netProfit)}</TableCell>
                  </TableRow>
                </TableFooter>
              </Table>
            </div>
          )}
          <p className="text-[12px] text-muted-foreground">
            Pendapatan dihitung dari nota lunas atau dibayar sebagian, menurut tanggal terbit. Pembelian stok tidak masuk beban; biayanya masuk lewat HPP saat part terjual.
          </p>
          <p className="text-[12px] text-muted-foreground tabular">Nilai nota rata-rata {formatRupiah(avg)} ({signed(avg - avgPrev)} {vs})</p>
        </section>
      </div>
    );
  }

  async function CashFlow() {
    const [flow, entries] = await Promise.all([cashFlowReport(user, period), listCashEntries(user, period, { accountId: params.akun, take: 100 })]);
    return (
      <div className="space-y-6">
        <section aria-labelledby="per-akun" className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="per-akun" className="text-base font-semibold">
              Per akun
            </h2>
            <ExportLink laporan="arus-kas" />
          </div>
          <ul className="divide-y rounded-md border bg-card text-sm sm:hidden">
            {flow.accounts.map((a) => (
              <li key={a.id} className="px-4 py-2.5">
                <div className="flex justify-between gap-2">
                  <span className="font-medium">{a.name}</span>
                  <span className="font-medium tabular">{formatRupiah(a.closing)}</span>
                </div>
                <p className="text-[12px] text-muted-foreground tabular">
                  Awal {formatRupiah(a.opening)} · <span className="text-ok">+{formatRupiah(a.inflow)}</span> · −{formatRupiah(a.outflow)}
                </p>
              </li>
            ))}
            <li className="flex justify-between gap-2 px-4 py-2.5 font-semibold">
              <span>Total</span>
              <span className="tabular">{formatRupiah(flow.totals.closing)}</span>
            </li>
          </ul>
          <div className="hidden overflow-x-auto rounded-md border bg-card sm:block">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Akun</TableHead>
                  <TableHead className="text-right">Saldo awal</TableHead>
                  <TableHead className="text-right">Masuk</TableHead>
                  <TableHead className="text-right">Keluar</TableHead>
                  <TableHead className="text-right">Saldo akhir</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {flow.accounts.map((a) => (
                  <TableRow key={a.id}>
                    <TableCell>
                      <Link href={`/admin/keuangan?${new URLSearchParams({ ...(periodQuery ? Object.fromEntries(new URLSearchParams(periodQuery)) : {}), t: "kas", akun: a.id }).toString()}`} className="hover:underline">
                        {a.name}
                      </Link>
                    </TableCell>
                    <TableCell className="text-right tabular">{formatRupiah(a.opening)}</TableCell>
                    <TableCell className="text-right tabular text-ok">{formatRupiah(a.inflow)}</TableCell>
                    <TableCell className="text-right tabular">{formatRupiah(a.outflow)}</TableCell>
                    <TableCell className="text-right font-medium tabular">{formatRupiah(a.closing)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
              <TableFooter>
                <TableRow>
                  <TableCell className="font-semibold">Total</TableCell>
                  <TableCell className="text-right tabular">{formatRupiah(flow.totals.opening)}</TableCell>
                  <TableCell className="text-right tabular">{formatRupiah(flow.totals.inflow)}</TableCell>
                  <TableCell className="text-right tabular">{formatRupiah(flow.totals.outflow)}</TableCell>
                  <TableCell className="text-right font-semibold tabular">{formatRupiah(flow.totals.closing)}</TableCell>
                </TableRow>
              </TableFooter>
            </Table>
          </div>
        </section>
        {flow.byKind.length ? (
          <section aria-labelledby="per-jenis" className="space-y-2">
            <h2 id="per-jenis" className="text-base font-semibold">
              Per jenis
            </h2>
            <ul className="divide-y rounded-md border bg-card text-sm">
              {flow.byKind.map((k) => (
                <li key={k.kind} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2">
                  <span>{CASH_KIND_LABEL[k.kind as keyof typeof CASH_KIND_LABEL] ?? k.kind}</span>
                  <span className="tabular text-muted-foreground">
                    {k.inflow ? <span className="text-ok">+{formatRupiah(k.inflow)}</span> : null}
                    {k.inflow && k.outflow ? " · " : null}
                    {k.outflow ? <span>−{formatRupiah(k.outflow)}</span> : null}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
        <section aria-labelledby="buku-kas" className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="buku-kas" className="text-base font-semibold">
              Buku kas {params.akun ? `· ${flow.accounts.find((a) => a.id === params.akun)?.name ?? ""}` : ""}
            </h2>
            {params.akun ? (
              <Link href={tabHref("kas")} className="text-sm text-muted-foreground hover:text-foreground">
                Semua akun
              </Link>
            ) : null}
          </div>
          {entries.length >= 100 ? <p className="text-[12px] text-muted-foreground">Menampilkan 100 mutasi terbaru. Semua mutasi ada di ekspor CSV.</p> : null}
          {entries.length === 0 ? (
            <p className="rounded-md border bg-card px-4 py-6 text-center text-sm text-muted-foreground">Tidak ada mutasi kas di periode ini.</p>
          ) : (
            <ul className="divide-y rounded-md border bg-card text-sm">
              {entries.map((e) => (
                <li key={e.id} className="flex items-start gap-3 px-4 py-2">
                  <span className="min-w-0 flex-1">
                    <span className="block">{CASH_KIND_LABEL[e.kind]}</span>
                    {e.note ? <span className="block break-words text-[13px] text-muted-foreground">{e.note}</span> : null}
                    <span className="block text-[12px] text-muted-foreground tabular">
                      {formatDateTime(e.date)} · {e.account.name}
                    </span>
                  </span>
                  <span className={cn("shrink-0 tabular", e.direction === "IN" ? "text-ok" : "")}>
                    {e.direction === "IN" ? "+" : "−"}
                    {formatRupiah(e.amount)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    );
  }

  async function Receivables() {
    const data = await receivablesReport(user);
    return (
      <div className="space-y-5">
        <dl className="grid grid-cols-2 gap-3 lg:grid-cols-5">
          <Kpi label="Total piutang" value={formatRupiah(data.total)} hint={`${data.items.length} nota`} />
          {AGING_BUCKETS.map((b) => {
            const v = data.buckets.get(b.key);
            return <Kpi key={b.key} label={b.label} value={formatRupiah(v?.amount ?? 0)} hint={`${v?.count ?? 0} nota`} />;
          })}
        </dl>
        <div className="flex justify-end">
          <ExportLink laporan="piutang" />
        </div>
        {data.items.length === 0 ? (
          <Empty className="border bg-card">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <WalletIcon />
              </EmptyMedia>
              <EmptyTitle>Tidak ada piutang</EmptyTitle>
              <EmptyDescription>Semua nota yang sudah terbit sudah lunas.</EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <div className="overflow-x-auto rounded-md border bg-card">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Nota</TableHead>
                  <TableHead>Pelanggan</TableHead>
                  <TableHead className="hidden sm:table-cell">Terbit</TableHead>
                  <TableHead className="text-right">Sisa</TableHead>
                  <TableHead className="text-right">Umur</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.items.map((i) => (
                  <TableRow key={i.id}>
                    <TableCell>
                      <Link href={`/admin/nota/${i.id}`} className="font-mono text-[13px] hover:underline">
                        {i.code}
                      </Link>
                      {i.workOrder?.pickedUpUnpaid ? <span className="block text-[12px] text-attention">Diambil belum lunas</span> : null}
                    </TableCell>
                    <TableCell>
                      {i.customer?.name ?? "Pelanggan umum"}
                      {i.workOrder?.vehicle.plate ? <span className="block font-mono text-[12px] text-muted-foreground">{i.workOrder.vehicle.plate}</span> : null}
                    </TableCell>
                    <TableCell className="hidden tabular sm:table-cell">{i.issuedAt ? formatDateShort(i.issuedAt) : "—"}</TableCell>
                    <TableCell className="text-right tabular">{formatRupiah(i.remaining)}</TableCell>
                    <TableCell className="text-right">
                      <StatusChip tone={i.bucket === "0-7" ? "neutral" : i.bucket === "8-30" ? "attention" : "urgent"}>{AGING_BUCKETS.find((b) => b.key === i.bucket)?.label}</StatusChip>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </div>
    );
  }

  async function Expenses() {
    const [rows, categories, accounts] = await Promise.all([listExpenses(user, period, { categoryId: params.kategori }), listExpenseCategories(user), accountBalances(user)]);
    const active = rows.filter((r) => !r.voidedAt);
    const total = active.reduce((s, r) => s + r.amount, 0);
    const byCat = new Map<string, number>();
    for (const r of active) byCat.set(r.category.name, (byCat.get(r.category.name) ?? 0) + r.amount);
    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm">
            Total <span className="font-semibold tabular">{formatRupiah(total)}</span> <span className="text-muted-foreground">· {active.length} catatan</span>
          </p>
          <div className="flex flex-wrap gap-2">
            <ExportLink laporan="pengeluaran" />
            {canWrite ? (
              <ExpenseDialog
                today={today}
                categories={categories.filter((c) => c.active).map((c) => ({ id: c.id, name: c.name }))}
                accounts={accounts.filter((a) => a.active).map((a) => ({ id: a.id, name: a.name }))}
              />
            ) : null}
          </div>
        </div>
        {byCat.size ? (
          <ul className="flex flex-wrap gap-2 text-[13px]">
            {[...byCat.entries()]
              .sort((a, b) => b[1] - a[1])
              .map(([name, amount]) => (
                <li key={name} className="rounded-md border bg-card px-2.5 py-1">
                  {name} <span className="tabular text-muted-foreground">{formatRupiah(amount)}</span>
                </li>
              ))}
          </ul>
        ) : null}
        {rows.length === 0 ? (
          <Empty className="border bg-card">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <ReceiptTextIcon />
              </EmptyMedia>
              <EmptyTitle>Belum ada pengeluaran di periode ini</EmptyTitle>
              <EmptyDescription>Catat biaya seperti listrik, sewa, dan bahan habis pakai supaya laba bersih akurat.</EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <ul className="divide-y rounded-md border bg-card text-sm">
            {rows.map((r) => (
              <li key={r.id} className={cn("flex flex-wrap items-center gap-x-3 gap-y-0.5 px-4 py-2", r.voidedAt && "text-muted-foreground")}>
                <span className="w-24 shrink-0 text-[12px] text-muted-foreground tabular">{formatDateShort(r.date)}</span>
                <span className="min-w-0 flex-1">
                  <span className={cn(r.voidedAt && "line-through")}>{r.category.name}</span>
                  {r.note ? <span className="text-muted-foreground"> · {r.note}</span> : null}
                  <span className="block text-[12px] text-muted-foreground">
                    {r.account.name}
                    {r.voidedAt ? ` · Dibatalkan: ${r.voidReason ?? ""}` : ""}
                  </span>
                </span>
                <span className={cn("tabular", r.voidedAt && "line-through")}>{formatRupiah(r.amount)}</span>
                {canWrite && !r.voidedAt ? <VoidExpenseButton expenseId={r.id} label={`${r.category.name} ${formatRupiah(r.amount)}`} /> : <span className="w-9" aria-hidden />}
              </li>
            ))}
          </ul>
        )}
        <section aria-labelledby="kategori" className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <h2 id="kategori" className="text-base font-semibold">
              Kategori
            </h2>
            {canWrite ? <CategoryDialog /> : null}
          </div>
          <ul className="divide-y rounded-md border bg-card text-sm">
            {categories.map((c) => (
              <li key={c.id} className="flex items-center gap-2 px-4 py-1.5">
                <span className={cn("min-w-0 flex-1", !c.active && "text-muted-foreground line-through")}>{c.name}</span>
                <span className="text-[12px] text-muted-foreground tabular">{c._count.expenses} catatan</span>
                {canWrite ? <CategoryDialog category={{ id: c.id, name: c.name, active: c.active }} /> : null}
              </li>
            ))}
          </ul>
        </section>
      </div>
    );
  }

  async function Accounts() {
    const accounts = await accountBalances(user);
    const active = accounts.filter((a) => a.active);
    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm">
            Total saldo <span className="font-semibold tabular">{formatRupiah(active.reduce((s, a) => s + a.balance, 0))}</span>
          </p>
          {canWrite ? (
            <div className="flex flex-wrap gap-2">
              <TransferDialog today={today} accounts={active.map((a) => ({ id: a.id, name: a.name, balance: a.balance }))} />
              <AccountDialog />
            </div>
          ) : null}
        </div>
        {accounts.length === 0 ? (
          <Empty className="border bg-card">
            <EmptyHeader>
              <EmptyTitle>Belum ada akun kas</EmptyTitle>
              <EmptyDescription>Tambahkan laci tunai dan rekening bank bengkel.</EmptyDescription>
            </EmptyHeader>
            <EmptyContent>{canWrite ? <AccountDialog /> : null}</EmptyContent>
          </Empty>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {accounts.map((a) => (
              <li key={a.id} className={cn("rounded-md border bg-card p-3", !a.active && "opacity-60")}>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-medium">{a.name}</p>
                    <p className="text-[12px] text-muted-foreground">
                      {a.kind === "CASH" ? "Tunai" : "Bank / e-wallet"}
                      {a.accountNumber ? ` · ${a.accountNumber}` : ""}
                      {!a.active ? " · tidak dipakai" : ""}
                    </p>
                  </div>
                  {canWrite ? (
                    <div className="-mr-2 -mt-1 flex">
                      {a.active ? <AdjustBalanceDialog account={{ id: a.id, name: a.name, balance: a.balance }} /> : null}
                      <AccountDialog account={{ id: a.id, name: a.name, kind: a.kind, accountNumber: a.accountNumber, active: a.active }} />
                    </div>
                  ) : null}
                </div>
                <p className={cn("mt-2 text-xl font-semibold tabular", a.balance < 0 && "text-urgent")}>{formatRupiah(a.balance)}</p>
                <Link href={`/admin/keuangan?t=kas&akun=${a.id}`} className="text-[12px] text-muted-foreground hover:text-foreground">
                  Lihat mutasi ({a._count.entries})
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    );
  }
}

function PlRow({ label, value, indent, strong }: { label: string; value: number; indent?: boolean; strong?: boolean }) {
  return (
    <TableRow>
      <TableCell className={cn("whitespace-normal", indent && "pl-6 text-muted-foreground", strong && "font-medium")}>{label}</TableCell>
      <TableCell className={cn("text-right tabular", strong && "font-medium", value < 0 && !strong && "text-muted-foreground")}>{formatRupiah(value)}</TableCell>
    </TableRow>
  );
}
