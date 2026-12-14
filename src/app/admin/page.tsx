import { ArrowRightIcon, CalendarDaysIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/admin/page-header";
import { Button } from "@/components/ui/button";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { PlateChip } from "@/components/ui/plate-chip";
import { StatusChip } from "@/components/ui/status-chip";
import { formatDate, formatTime, wibDateKey } from "@/lib/date";
import { formatRupiah } from "@/lib/money";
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

  return (
    <div className="space-y-6">
      <PageHeader title="Hari Ini" description={formatDate(new Date())} />

      {money && month ? (
        <section aria-label="Keuangan hari ini" className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <MoneyStat label="Omzet hari ini" value={money.revenue} hint={`${money.invoices} nota`} />
          <MoneyStat label="Laba kotor hari ini" value={money.grossProfit} />
          <MoneyStat label="Kas masuk hari ini" value={money.cashIn} />
          <MoneyStat label="Laba bersih bulan ini" value={month.netProfit} hint={`Omzet ${formatRupiah(month.revenue)}`} href="/admin/keuangan" />
        </section>
      ) : null}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Booking hari ini" value={expected} href={canManage ? "/admin/booking" : undefined} />
        {canManage ? <Stat label="Menunggu konfirmasi" value={pending} href="/admin/booking" tone={pending > 0 ? "attention" : undefined} /> : null}
        {remind ? (
          <Stat
            label="Besok perlu diingatkan"
            value={remind.count}
            href={`/admin/booking?tanggal=${remind.date}`}
            tone={remind.count > 0 ? "attention" : undefined}
          />
        ) : null}
        {can(user.role, "payment.write") ? <Stat label="Bukti bayar menunggu" value={proofs} href="/admin/pembayaran" tone={proofs > 0 ? "attention" : undefined} /> : null}
        {can(user.role, "order.manage") ? <Stat label="Pesanan perlu diproses" value={orders} href="/admin/pesanan" tone={orders > 0 ? "attention" : undefined} /> : null}
        {can(user.role, "catalog.write") && lowStock > 0 ? <Stat label="Stok di bawah minimum" value={lowStock} href={can(user.role, "stock.read") ? "/admin/stok" : "/admin/katalog?tab=produk"} tone="attention" /> : null}
        {remindersDue > 0 ? <Stat label="Pengingat servis perlu dikirim" value={remindersDue} href="/admin/pengingat" tone="attention" /> : null}
        {reviewsPending > 0 ? <Stat label="Ulasan menunggu moderasi" value={reviewsPending} href="/admin/ulasan" tone="attention" /> : null}
        {summary ? <Stat label="Pelanggan" value={summary.customers} href="/admin/pelanggan" /> : null}
        {summary && !remind ? <Stat label="Kendaraan" value={summary.vehicles} /> : null}
      </div>

      <section aria-labelledby="wo-heading" className="space-y-2">
        <div className="flex items-center justify-between gap-3">
          <h2 id="wo-heading" className="text-sm font-medium">
            {user.role === "MEKANIK" ? "WO kamu di bengkel" : "Di bengkel sekarang"} <span className="text-muted-foreground tabular">({woTotal})</span>
          </h2>
          <Link href={user.role === "MEKANIK" ? "/admin/mekanik" : "/admin/bengkel"} className="inline-flex items-center gap-1 text-sm text-primary hover:underline">
            {user.role === "MEKANIK" ? "Mode mekanik" : "Buka papan"} <ArrowRightIcon className="size-3.5" aria-hidden />
          </Link>
        </div>
        <ul className="grid grid-cols-3 gap-2 sm:grid-cols-6">
          {woColumns.map((c) => (
            <li key={c.status}>
              <Link href="/admin/bengkel" className="block rounded-md border bg-card px-3 py-2 hover:bg-muted/60">
                <span className="block text-xl font-semibold tabular">{c.count}</span>
                <span className="block truncate text-[12px] text-muted-foreground">{c.label}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="booking-heading" className="space-y-2">
        <div className="flex items-center justify-between gap-3">
          <h2 id="booking-heading" className="text-sm font-medium">
            Jadwal booking hari ini
          </h2>
          {canManage && today.length > 0 ? (
            <Link href="/admin/booking" className="inline-flex items-center gap-1 text-sm text-primary hover:underline">
              Kelola <ArrowRightIcon className="size-3.5" aria-hidden />
            </Link>
          ) : null}
        </div>
        {today.length === 0 ? (
          <Empty className="border bg-card">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <CalendarDaysIcon />
              </EmptyMedia>
              <EmptyTitle>Belum ada booking untuk hari ini.</EmptyTitle>
              <EmptyDescription>
                {canManage ? "Booking dari website masuk otomatis. Booking lewat telepon atau WA bisa dicatat dari halaman Booking." : "Jadwal mobil yang datang hari ini tampil di sini."}
              </EmptyDescription>
            </EmptyHeader>
            {canManage ? (
              <EmptyContent>
                <Button asChild size="sm">
                  <Link href="/admin/booking?baru=1">Buat booking</Link>
                </Button>
              </EmptyContent>
            ) : null}
          </Empty>
        ) : (
          <ol className="divide-y rounded-md border bg-card">
            {today.map((b) => (
              <li key={b.id} className="flex items-start gap-3 px-4 py-3">
                <span className="w-12 shrink-0 pt-0.5 text-sm font-semibold tabular">{formatTime(b.time)}</span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <PlateChip plate={b.plate} />
                    {b.customerName ? <span className="text-sm font-medium">{b.customerName}</span> : null}
                  </div>
                  {b.services.length > 0 ? <p className="mt-1 text-sm">{b.services.join(", ")}</p> : null}
                  {b.complaint ? <p className="mt-0.5 line-clamp-1 text-[13px] text-muted-foreground">{b.complaint}</p> : null}
                </div>
                <StatusChip tone={BOOKING_STATUS_TONE[b.status]}>{BOOKING_STATUS_LABEL[b.status]}</StatusChip>
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}

function Stat({ label, value, href, tone }: { label: string; value: number; href?: string; tone?: "attention" }) {
  const body = (
    <>
      <p className="text-[13px] text-muted-foreground">{label}</p>
      <p className={`tabular mt-1 text-right text-xl font-semibold ${tone === "attention" ? "text-attention" : ""}`}>{value.toLocaleString("id-ID")}</p>
    </>
  );
  return href ? (
    <Link href={href} className="rounded-md border bg-card px-4 py-3 outline-none transition-colors hover:border-foreground/30 focus-visible:ring-3 focus-visible:ring-ring/50">
      {body}
    </Link>
  ) : (
    <div className="rounded-md border bg-card px-4 py-3">{body}</div>
  );
}

function MoneyStat({ label, value, hint, href }: { label: string; value: number; hint?: string; href?: string }) {
  const body = (
    <>
      <p className="text-[13px] text-muted-foreground">{label}</p>
      <p className={`tabular mt-1 text-right text-lg font-semibold sm:text-xl ${value < 0 ? "text-urgent" : ""}`}>{formatRupiah(value)}</p>
      {hint ? <p className="text-right text-[12px] text-muted-foreground tabular">{hint}</p> : null}
    </>
  );
  return href ? (
    <Link href={href} className="rounded-md border bg-card px-4 py-3 outline-none transition-colors hover:border-foreground/30 focus-visible:ring-3 focus-visible:ring-ring/50">
      {body}
    </Link>
  ) : (
    <div className="rounded-md border bg-card px-4 py-3">{body}</div>
  );
}
