import { ArrowRightIcon, BadgeCheckIcon, BellRingIcon, BoxesIcon, CalendarClockIcon, CalendarDaysIcon, CircleCheckIcon, ChevronRightIcon, MessageSquareQuoteIcon, ShoppingBagIcon, type LucideIcon } from "lucide-react";
import { Kpi } from "@/components/admin/finance/period";
import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/admin/page-header";
import { Button } from "@/components/ui/button";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { PlateChip } from "@/components/ui/plate-chip";
import { StatusChip } from "@/components/ui/status-chip";
import { formatDate, formatTime, wibDateKey } from "@/lib/date";
import { formatRupiah } from "@/lib/money";
import { cn } from "@/lib/utils";
import { BOOKING_STATUS_LABEL, BOOKING_STATUS_TONE } from "@/lib/labels";
import { can } from "@/lib/rbac";
import { requireUser } from "@/lib/session";
import { countPendingBookings, countTomorrowToRemind, listTodayBookings } from "@/modules/booking/queries";
import { countPendingReviews, countRemindersDue, getTodaySummary } from "@/modules/crm/queries";
import { countActiveByStatus } from "@/modules/workorder/queries";
import { countLowStock } from "@/modules/catalog/queries";
import { countPendingProofs } from "@/modules/invoice/queries";
import { countOrdersNeedingAction } from "@/modules/order/queries";
import { profitLossReport, todayFinance } from "@/modules/finance/queries";
import { addDays, monthStart } from "@/modules/finance/service";
import { KANBAN_COLUMNS } from "@/modules/workorder/service";

export const metadata: Metadata = { title: "Hari Ini" };

export default async function TodayPage() {
  const user = await requireUser("/admin");
  const canManage = can(user.role, "booking.read");
  const todayKey = wibDateKey(new Date());
  const isOwner = can(user.role, "finance.read");
  const [summary, today, pending, remind, woCounts, proofs, lowStock, orders, money, month, remindersDue, reviewsPending] = await Promise.all([
    getTodaySummary(user),
    listTodayBookings(user),
    canManage ? countPendingBookings(user) : Promise.resolve(0),
    canManage ? countTomorrowToRemind(user) : Promise.resolve(null),
    countActiveByStatus(user),
    countPendingProofs(user),
    countLowStock(user),
    can(user.role, "order.manage") ? countOrdersNeedingAction() : Promise.resolve(0),
    isOwner ? todayFinance(user, todayKey, addDays(todayKey, 1)) : Promise.resolve(null),
    isOwner ? profitLossReport(user, { from: monthStart(todayKey), to: addDays(todayKey, 1) }) : Promise.resolve(null),
    countRemindersDue(user),
    countPendingReviews(user),
  ]);
  const woColumns = KANBAN_COLUMNS.map((c) => ({ ...c, count: c.includes.reduce((n, s) => n + (woCounts.get(s) ?? 0), 0) }));
  const woTotal = woColumns.reduce((n, c) => n + c.count, 0);
  const expected = today.filter((b) => b.status === "PENDING" || b.status === "CONFIRMED").length;

  const actions: ActionItem[] = [
    canManage ? { label: "Booking menunggu konfirmasi", count: pending, href: "/admin/booking", icon: CalendarClockIcon } : null,
    remind ? { label: "Booking besok perlu diingatkan", count: remind.count, href: `/admin/booking?tanggal=${remind.date}`, icon: CalendarDaysIcon } : null,
    can(user.role, "payment.write") ? { label: "Bukti bayar perlu diperiksa", count: proofs, href: "/admin/pembayaran", icon: BadgeCheckIcon } : null,
    can(user.role, "order.manage") ? { label: "Pesanan toko perlu diproses", count: orders, href: "/admin/pesanan", icon: ShoppingBagIcon } : null,
    can(user.role, "catalog.write")
      ? { label: "Stok di bawah minimum", count: lowStock, href: can(user.role, "stock.read") ? "/admin/stok" : "/admin/katalog?tab=produk", icon: BoxesIcon }
      : null,
    { label: "Pengingat servis perlu dikirim", count: remindersDue, href: "/admin/pengingat", icon: BellRingIcon },
    { label: "Ulasan menunggu moderasi", count: reviewsPending, href: "/admin/ulasan", icon: MessageSquareQuoteIcon },
  ].filter((a): a is ActionItem => a !== null && a.count > 0);
  const actionTotal = actions.reduce((n, a) => n + a.count, 0);
  const boardHref = user.role === "MEKANIK" ? "/admin/mekanik" : "/admin/bengkel";

  return (
    <div className="space-y-6">
      <PageHeader
        title="Hari Ini"
        description={formatDate(new Date())}
        action={
          canManage ? (
            <Button asChild size="sm">
              <Link href="/admin/booking?baru=1">Buat Booking</Link>
            </Button>
          ) : null
        }
      />

      {money && month ? (
        <section aria-label="Keuangan hari ini">
          <dl className="kpi-grid grid grid-cols-2 lg:grid-cols-4">
            <Kpi label="Omzet hari ini" value={formatRupiah(money.revenue)} hint={`${money.invoices} nota`} />
            <Kpi label="Laba kotor hari ini" value={formatRupiah(money.grossProfit)} />
            <Kpi label="Kas masuk hari ini" value={formatRupiah(money.cashIn)} />
            <Link href="/admin/keuangan" className="block outline-none transition-colors hover:bg-muted/50 focus-visible:bg-muted/60">
              <Kpi label="Laba bersih bulan ini" value={formatRupiah(month.netProfit)} hint={`Omzet ${formatRupiah(month.revenue)}`} />
            </Link>
          </dl>
        </section>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="min-w-0 space-y-6">
          <section aria-labelledby="wo-heading" className="rounded-md border bg-card">
            <PanelHeading id="wo-heading" title={user.role === "MEKANIK" ? "WO Kamu di Bengkel" : "Di Bengkel Sekarang"} count={woTotal}>
              <Link href={boardHref} className="inline-flex items-center gap-1 text-[13px] font-medium text-primary hover:underline">
                {user.role === "MEKANIK" ? "Mode Mekanik" : "Buka Papan"} <ArrowRightIcon className="size-3.5" aria-hidden />
              </Link>
            </PanelHeading>
            <div className="px-4 pt-3">
              <div className="flex h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden>
                {woTotal > 0
                  ? woColumns.map((c) => (c.count > 0 ? <span key={c.status} className={cn("h-full", STAGE_TONE[c.status])} style={{ width: `${(c.count / woTotal) * 100}%` }} /> : null))
                  : null}
              </div>
            </div>
            <ul className="grid grid-cols-3 sm:grid-cols-6">
              {woColumns.map((c) => (
                <li key={c.status}>
                  <Link href={boardHref} className="group block px-4 py-3 outline-none transition-colors hover:bg-muted/50 focus-visible:bg-muted/60">
                    <span className={cn("block text-xl font-semibold tracking-tight tabular", c.count === 0 && "text-muted-foreground/60")}>{c.count}</span>
                    <span className="mt-0.5 flex items-center gap-1.5 text-[12px] text-muted-foreground">
                      <span aria-hidden className={cn("size-1.5 shrink-0 rounded-full", STAGE_TONE[c.status])} />
                      <span className="truncate">{STAGE_SHORT[c.status] ?? c.label}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>

          <section aria-labelledby="booking-heading" className="rounded-md border bg-card">
            <PanelHeading id="booking-heading" title="Jadwal Booking Hari Ini" count={expected}>
              {canManage && today.length > 0 ? (
                <Link href="/admin/booking" className="inline-flex items-center gap-1 text-[13px] font-medium text-primary hover:underline">
                  Kelola Booking <ArrowRightIcon className="size-3.5" aria-hidden />
                </Link>
              ) : null}
            </PanelHeading>
            {today.length === 0 ? (
              <Empty className="border-0 py-10">
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <CalendarDaysIcon />
                  </EmptyMedia>
                  <EmptyTitle>Belum ada booking hari ini</EmptyTitle>
                  <EmptyDescription>
                    {canManage ? "Booking dari website masuk otomatis." : "Jadwal mobil yang datang hari ini tampil di sini."}
                  </EmptyDescription>
                </EmptyHeader>
                {canManage ? (
                  <EmptyContent>
                    <Button asChild size="sm" variant="outline">
                      <Link href="/admin/booking">Buka Kalender Booking</Link>
                    </Button>
                  </EmptyContent>
                ) : null}
              </Empty>
            ) : (
              <ol className="divide-y">
                {today.map((b) => (
                  <li key={b.id} className="flex items-start gap-4 px-4 py-3">
                    <span className="w-11 shrink-0 pt-0.5 text-sm font-semibold tabular">{formatTime(b.time)}</span>
                    <span aria-hidden className="mt-1 w-px self-stretch bg-border" />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <PlateChip plate={b.plate} />
                        {b.customerName ? <span className="text-sm font-medium">{b.customerName}</span> : null}
                      </div>
                      {b.services.length > 0 ? <p className="mt-1 text-[13px]">{b.services.join(", ")}</p> : null}
                      {b.complaint ? <p className="mt-0.5 line-clamp-1 text-[13px] text-muted-foreground">{b.complaint}</p> : null}
                    </div>
                    <StatusChip tone={BOOKING_STATUS_TONE[b.status]}>{BOOKING_STATUS_LABEL[b.status]}</StatusChip>
                  </li>
                ))}
              </ol>
            )}
          </section>
        </div>

        <aside className="space-y-6">
          <section aria-labelledby="todo-heading" className="rounded-md border bg-card">
            <PanelHeading id="todo-heading" title="Perlu Tindakan" count={actionTotal} />
            {actions.length === 0 ? (
              <div className="flex items-start gap-3 px-4 py-5">
                <CircleCheckIcon className="mt-0.5 size-4 shrink-0 text-ok" aria-hidden />
                <div>
                  <p className="text-sm font-medium">Semua beres.</p>
                  <p className="mt-0.5 text-[13px] text-muted-foreground">Tidak ada yang menunggu. Booking, bukti bayar, dan pesanan baru akan muncul di sini.</p>
                </div>
              </div>
            ) : (
              <ul className="divide-y">
                {actions.map((a) => (
                  <li key={a.label}>
                    <Link href={a.href} className="group flex items-center gap-3 px-4 py-2.5 outline-none transition-colors hover:bg-muted/50 focus-visible:bg-muted/60">
                      <a.icon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                      <span className="min-w-0 flex-1 truncate text-[13px]">{a.label}</span>
                      <span className="tabular rounded-sm bg-attention-subtle px-1.5 py-px text-[12px] font-semibold text-attention">{a.count.toLocaleString("id-ID")}</span>
                      <ChevronRightIcon className="size-3.5 shrink-0 text-muted-foreground/60 transition-transform group-hover:translate-x-0.5" aria-hidden />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {summary ? (
            <section aria-label="Data pelanggan">
              <dl className="kpi-grid grid grid-cols-2">
                <Link href="/admin/pelanggan" className="block outline-none transition-colors hover:bg-muted/50 focus-visible:bg-muted/60">
                  <Kpi label="Pelanggan" value={summary.customers.toLocaleString("id-ID")} />
                </Link>
                <Kpi label="Kendaraan" value={summary.vehicles.toLocaleString("id-ID")} />
              </dl>
            </section>
          ) : null}
        </aside>
      </div>
    </div>
  );
}

type ActionItem = { label: string; count: number; href: string; icon: LucideIcon };

/** Label ringkas di strip alur supaya tidak terpotong di 6 kolom. */
const STAGE_SHORT: Record<string, string> = { AWAITING_APPROVAL: "Persetujuan" };

/** Warna tahap WO di strip alur bengkel: urut dari menunggu → siap. */
const STAGE_TONE: Record<string, string> = {
  QUEUED: "bg-muted-foreground/40",
  INSPECTING: "bg-info",
  AWAITING_APPROVAL: "bg-attention",
  IN_PROGRESS: "bg-primary",
  QC: "bg-info/60",
  READY: "bg-ok",
};

function PanelHeading({ id, title, count, children }: { id: string; title: string; count?: number; children?: React.ReactNode }) {
  return (
    <div className="flex h-11 items-center justify-between gap-3 border-b px-4">
      <h2 id={id} className="flex items-center gap-2 text-sm font-semibold">
        {title}
        {count !== undefined ? <span className="tabular rounded-sm bg-muted px-1.5 py-px text-[12px] font-medium text-muted-foreground">{count}</span> : null}
      </h2>
      {children}
    </div>
  );
}
