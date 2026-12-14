import { CalendarDaysIcon, ChevronLeftIcon, ChevronRightIcon, MessageCircleIcon, SettingsIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { BookingActions } from "@/components/admin/booking/booking-actions";
import { BookingWaProvider } from "@/components/admin/booking/booking-wa-provider";
import { NewBookingSheet } from "@/components/admin/booking/new-booking-sheet";
import { Forbidden } from "@/components/admin/forbidden";
import { PageHeader } from "@/components/admin/page-header";
import { Button } from "@/components/ui/button";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { PlateChip } from "@/components/ui/plate-chip";
import { StatusChip } from "@/components/ui/status-chip";
import { formatDate, formatTime, wibDateKey } from "@/lib/date";
import { BOOKING_STATUS_LABEL, BOOKING_STATUS_TONE } from "@/lib/labels";
import { formatPhone } from "@/lib/phone";
import { can } from "@/lib/rbac";
import { requireUser } from "@/lib/session";
import { cn } from "@/lib/utils";
import { getAdminScheduleView, listBookings, listPendingBookings, type AdminBooking } from "@/modules/booking/queries";
import { addDays, isDateKey, weekdayOf, type BookingDay } from "@/modules/booking/service";
import { listActiveServices } from "@/modules/catalog/queries";
import { getSetting } from "@/modules/settings/queries";
import { listMechanics } from "@/modules/workorder/queries";
import { SETTING_KEYS, generationsSchema } from "@/modules/settings/schema";

export const metadata: Metadata = { title: "Booking" };

type Props = { searchParams: Promise<{ tanggal?: string; tampilan?: string; baru?: string }> };

const dayHeading = new Intl.DateTimeFormat("id-ID", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long", year: "numeric" });
const dayShort = new Intl.DateTimeFormat("id-ID", { timeZone: "UTC", weekday: "short", day: "numeric", month: "short" });
const keyDate = (key: string) => new Date(`${key}T00:00:00.000Z`);

export default async function BookingAdminPage({ searchParams }: Props) {
  const user = await requireUser("/admin/booking");
  if (!can(user.role, "booking.read")) return <Forbidden description="Daftar booking hanya untuk Pemilik dan Admin. Jadwal hari ini ada di halaman Hari Ini." />;

  const params = await searchParams;
  const now = new Date();
  const today = wibDateKey(now);
  const date = params.tanggal && isDateKey(params.tanggal) ? params.tanggal : today;
  const week = params.tampilan === "minggu";
  // Minggu dimulai Senin.
  const weekStart = addDays(date, -((weekdayOf(date) + 6) % 7));
  const from = week ? weekStart : date;
  const to = week ? addDays(weekStart, 6) : date;

  const canCheckIn = can(user.role, "wo.manage");
  const [view, bookings, pending, services, generations, mechanics] = await Promise.all([
    getAdminScheduleView(user, from, to, now),
    listBookings(user, from, to),
    listPendingBookings(user, now),
    listActiveServices(user),
    getSetting(SETTING_KEYS.generations, generationsSchema),
    canCheckIn ? listMechanics() : Promise.resolve(undefined),
  ]);
  const genLabel = new Map((generations ?? []).map((g) => [g.code, g.label]));
  const step = week ? 7 : 1;
  const viewHref = (d: string, w = week) => `/admin/booking?tanggal=${d}${w ? "&tampilan=minggu" : ""}`;
  const canWrite = can(user.role, "booking.write");
  // Booking menunggu di tanggal yang sedang dilihat sudah tampil di slotnya; panel hanya untuk tanggal lain.
  const pendingElsewhere = pending.filter((b) => {
    const key = wibDateKey(b.slotStart);
    return key < from || key > to;
  });

  return (
    <BookingWaProvider mechanics={mechanics}>
    <div className="space-y-6">
      <PageHeader
        title="Booking"
        description={week ? `Minggu ${dayShort.format(keyDate(from))} - ${dayShort.format(keyDate(to))}` : dayHeading.format(keyDate(date))}
        action={
          canWrite ? (
            <NewBookingSheet
              key={params.baru === "1" ? "baru" : "tombol"}
              services={services}
              generations={(generations ?? []).map((g) => ({ code: g.code, label: g.label }))}
              defaultDate={date < today ? today : date}
              openInitially={params.baru === "1"}
            />
          ) : null
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-1">
          <Button asChild variant="outline" size="icon-sm" aria-label={week ? "Minggu sebelumnya" : "Hari sebelumnya"}>
            <Link href={viewHref(addDays(date, -step))}>
              <ChevronLeftIcon aria-hidden />
            </Link>
          </Button>
          <Button asChild variant="outline" size="sm" disabled={date === today}>
            <Link href={viewHref(today)}>Hari ini</Link>
          </Button>
          <Button asChild variant="outline" size="icon-sm" aria-label={week ? "Minggu berikutnya" : "Hari berikutnya"}>
            <Link href={viewHref(addDays(date, step))}>
              <ChevronRightIcon aria-hidden />
            </Link>
          </Button>
        </div>
        <nav aria-label="Tampilan" className="ml-auto inline-flex rounded-sm border p-0.5">
          {[
            { label: "Hari", active: !week, href: viewHref(date, false) },
            { label: "Minggu", active: week, href: viewHref(date, true) },
          ].map((tab) => (
            <Link
              key={tab.label}
              href={tab.href}
              aria-current={tab.active ? "page" : undefined}
              className={cn(
                "rounded-[3px] px-3 py-1 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                tab.active ? "bg-muted font-medium" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {tab.label}
            </Link>
          ))}
        </nav>
      </div>

      {pendingElsewhere.length > 0 ? (
        <section aria-labelledby="perlu-konfirmasi" className="rounded-md border border-attention/40 bg-card">
          <h2 id="perlu-konfirmasi" className="flex items-center justify-between gap-3 border-b px-4 py-3 text-sm font-semibold">
            <span>Menunggu konfirmasi di tanggal lain</span>
            <span className="rounded-full bg-attention-subtle px-2 py-0.5 text-xs text-attention tabular">{pendingElsewhere.length}</span>
          </h2>
          <ul className="divide-y">
            {pendingElsewhere.map((b) => (
              <BookingRow key={b.id} booking={b} genLabel={genLabel} now={now} showDate />
            ))}
          </ul>
        </section>
      ) : null}

      {!view ? (
        <Empty className="border bg-card">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <SettingsIcon />
            </EmptyMedia>
            <EmptyTitle>Jam buka dan slot belum diatur.</EmptyTitle>
            <EmptyDescription>Atur jam buka, panjang slot, dan kapasitas di Pengaturan supaya booking bisa diterima.</EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : week ? (
        <WeekView days={view.days} bookings={bookings} today={today} hrefFor={(d) => viewHref(d, false)} />
      ) : (
        <DayView day={view.days[0]!} capacity={view.schedule.capacityPerSlot} bookings={bookings} genLabel={genLabel} now={now} canWrite={canWrite} />
      )}
    </div>
    </BookingWaProvider>
  );
}

function DayView({
  day,
  capacity,
  bookings,
  genLabel,
  now,
  canWrite,
}: {
  day: BookingDay;
  capacity: number;
  bookings: AdminBooking[];
  genLabel: Map<string, string>;
  now: Date;
  canWrite: boolean;
}) {
  const active = bookings.filter((b) => b.status !== "CANCELLED" && b.status !== "NO_SHOW");
  const inactive = bookings.filter((b) => b.status === "CANCELLED" || b.status === "NO_SHOW");
  const bySlot = new Map<string, AdminBooking[]>();
  for (const b of active) {
    const key = b.slotStart.toISOString();
    bySlot.set(key, [...(bySlot.get(key) ?? []), b]);
  }
  const slotKeys = new Set(day.slots.map((s) => s.start.toISOString()));
  const outside = active.filter((b) => !slotKeys.has(b.slotStart.toISOString()));

  if (day.closed && active.length === 0) {
    return (
      <Empty className="border bg-card">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <CalendarDaysIcon />
          </EmptyMedia>
          <EmptyTitle>Bengkel tutup di tanggal ini.</EmptyTitle>
          <EmptyDescription>{day.closedReason ?? "Hari libur mingguan sesuai jam buka di Pengaturan."}</EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }

  return (
    <div className="space-y-6">
      <section aria-label="Slot hari ini" className="overflow-hidden rounded-md border bg-card">
        {active.length === 0 ? (
          <p className="border-b px-4 py-3 text-sm text-muted-foreground">
            Belum ada booking untuk tanggal ini.{canWrite ? " Booking dari telepon atau WA bisa dicatat lewat tombol Booking baru." : ""}
          </p>
        ) : null}
        <ol className="divide-y">
          {day.slots.map((slot) => {
            const list = bySlot.get(slot.start.toISOString()) ?? [];
            const full = slot.booked >= capacity;
            return (
              <li key={slot.time} className="grid grid-cols-[64px_minmax(0,1fr)] sm:grid-cols-[88px_minmax(0,1fr)]">
                <div className="border-r px-3 py-3">
                  <p className="text-sm font-semibold tabular">{slot.time.replace(":", ".")}</p>
                  <p className={cn("mt-0.5 text-xs tabular", full ? "text-attention" : "text-muted-foreground")}>
                    {slot.booked}/{capacity}
                    <span className="sr-only"> terisi</span>
                  </p>
                  <div aria-hidden className="mt-1.5 flex gap-0.5">
                    {Array.from({ length: capacity }, (_, i) => (
                      <span key={i} className={cn("h-1 flex-1 rounded-full", i < slot.booked ? (full ? "bg-attention" : "bg-primary") : "bg-muted")} />
                    ))}
                  </div>
                </div>
                {list.length > 0 ? (
                  <ul className="divide-y">
                    {list.map((b) => (
                      <BookingRow key={b.id} booking={b} genLabel={genLabel} now={now} />
                    ))}
                  </ul>
                ) : (
                  <p className="self-center px-4 py-3 text-[13px] text-muted-foreground">Kosong</p>
                )}
              </li>
            );
          })}
        </ol>
      </section>

      {outside.length > 0 ? (
        <section aria-labelledby="luar-slot" className="rounded-md border bg-card">
          <h2 id="luar-slot" className="border-b px-4 py-3 text-sm font-semibold">
            Di luar jam slot
          </h2>
          <ul className="divide-y">
            {outside.map((b) => (
              <BookingRow key={b.id} booking={b} genLabel={genLabel} now={now} />
            ))}
          </ul>
        </section>
      ) : null}

      {inactive.length > 0 ? (
        <section aria-labelledby="batal" className="rounded-md border bg-card">
          <h2 id="batal" className="border-b px-4 py-3 text-sm font-semibold text-muted-foreground">
            Batal dan tidak datang
          </h2>
          <ul className="divide-y opacity-80">
            {inactive.map((b) => (
              <BookingRow key={b.id} booking={b} genLabel={genLabel} now={now} />
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}

function BookingRow({ booking: b, genLabel, now, showDate }: { booking: AdminBooking; genLabel: Map<string, string>; now: Date; showDate?: boolean }) {
  return (
    <li className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-start">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          {showDate ? (
            <Link href={`/admin/booking?tanggal=${wibDateKey(b.slotStart)}`} className="text-sm font-semibold tabular hover:underline">
              {formatDate(b.slotStart)} · {formatTime(b.slotStart)}
            </Link>
          ) : null}
          <PlateChip plate={b.vehicle.plate} />
          <span className="text-sm font-medium">{b.customer.name}</span>
          <span className="text-[13px] text-muted-foreground tabular">{formatPhone(b.customer.phone)}</span>
        </div>
        <p className="mt-1 text-[13px] text-muted-foreground">
          {genLabel.get(b.vehicle.generation) ?? "Generasi belum diketahui"}
          {b.vehicle.year ? ` · ${b.vehicle.year}` : ""}
          {" · "}
          <span className="font-mono">{b.code}</span>
          {b.source === "ADMIN" ? " · dibuat tim" : ""}
        </p>
        {b.services.length > 0 ? <p className="mt-1.5 text-sm">{b.services.join(", ")}</p> : null}
        {b.complaint ? <p className="mt-1 line-clamp-2 text-sm text-pretty text-muted-foreground">&ldquo;{b.complaint}&rdquo;</p> : null}
        {b.cancelReason && b.status === "CANCELLED" ? <p className="mt-1 text-[13px] text-muted-foreground">Alasan batal: {b.cancelReason}</p> : null}
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <StatusChip tone={BOOKING_STATUS_TONE[b.status]}>{BOOKING_STATUS_LABEL[b.status]}</StatusChip>
          {b.waSent.length > 0 ? (
            <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
              <MessageCircleIcon className="size-3" aria-hidden /> WA terkirim
            </span>
          ) : null}
        </div>
      </div>
      <BookingActions
        now={now}
        booking={{ id: b.id, code: b.code, token: b.token, status: b.status, slotStart: b.slotStart, plate: b.vehicle.plate, waSent: b.waSent, customerName: b.customer.name, complaint: b.complaint }}
      />
    </li>
  );
}

function WeekView({
  days,
  bookings,
  today,
  hrefFor,
}: {
  days: BookingDay[];
  bookings: AdminBooking[];
  today: string;
  hrefFor: (date: string) => string;
}) {
  const pendingByDay = new Map<string, number>();
  const activeByDay = new Map<string, number>();
  for (const b of bookings) {
    const key = wibDateKey(b.slotStart);
    if (b.status === "PENDING") pendingByDay.set(key, (pendingByDay.get(key) ?? 0) + 1);
    if (b.status === "PENDING" || b.status === "CONFIRMED" || b.status === "CHECKED_IN") activeByDay.set(key, (activeByDay.get(key) ?? 0) + 1);
  }
  return (
    <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
      {days.map((day) => {
        const capacityTotal = day.slots.reduce((n, s) => n + s.booked + s.remaining, 0);
        const used = day.slots.reduce((n, s) => n + s.booked, 0);
        const pending = pendingByDay.get(day.date) ?? 0;
        return (
          <li key={day.date}>
            <Link
              href={hrefFor(day.date)}
              className={cn(
                "block h-full rounded-md border bg-card p-3 outline-none transition-colors hover:border-foreground/30 focus-visible:ring-3 focus-visible:ring-ring/50",
                day.date === today && "border-primary",
              )}
            >
              <p className="text-sm font-semibold">{dayShort.format(keyDate(day.date))}</p>
              {day.closed ? (
                <p className="mt-2 text-[13px] text-muted-foreground">{day.closedReason ?? "Tutup"}</p>
              ) : (
                <>
                  <p className="mt-2 text-[20px] leading-none font-semibold tabular">
                    {activeByDay.get(day.date) ?? 0}
                    <span className="ml-1 text-xs font-normal text-muted-foreground">booking</span>
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground tabular">
                    {used}/{capacityTotal} kapasitas
                  </p>
                  <div aria-hidden className="mt-2 flex gap-0.5">
                    {day.slots.map((s) => (
                      <span
                        key={s.time}
                        title={`${s.time} · ${s.booked} booking`}
                        className={cn("h-6 flex-1 rounded-[2px]", s.remaining === 0 ? "bg-attention/70" : s.booked > 0 ? "bg-primary/60" : "bg-muted")}
                      />
                    ))}
                  </div>
                  {pending > 0 ? (
                    <StatusChip tone="attention" className="mt-2">
                      {pending} menunggu
                    </StatusChip>
                  ) : null}
                </>
              )}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
