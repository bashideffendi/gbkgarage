import { CalendarPlusIcon, CircleAlertIcon, ClockIcon, MapPinIcon, NavigationIcon, WrenchIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CancelBookingButton } from "@/components/portal/cancel-booking-button";
import { CopyButton } from "@/components/public/copy-button";
import { WaButton } from "@/components/public/wa-button";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { PlateChip } from "@/components/ui/plate-chip";
import { StatusChip } from "@/components/ui/status-chip";
import { absoluteUrl } from "@/config/site";
import { formatDateTime, formatDuration, formatTime } from "@/lib/date";
import { BOOKING_STATUS_LABEL, BOOKING_STATUS_TONE } from "@/lib/labels";
import { formatPlate } from "@/lib/plate";
import { buildWaLink } from "@/lib/wa";
import { getBookingByToken } from "@/modules/booking/queries";
import { longDayDate } from "@/modules/booking/wa";
import { getPublicSiteState } from "@/modules/settings/queries";
import { breakRows, openingHoursRows } from "@/modules/settings/schedule-format";

// Halaman bertoken: selalu dinamis dan tidak diindeks (CLAUDE.md aturan 7).
export const dynamic = "force-dynamic";

type Props = { params: Promise<{ token: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { token } = await params;
  const booking = await getBookingByToken(token);
  return { title: booking ? `Booking ${booking.code}` : "Booking", robots: { index: false, follow: false } };
}

const STATUS_NOTE = {
  PENDING: "Slot ini sudah ditahan untukmu. Bengkel akan mengonfirmasi lewat WhatsApp.",
  CONFIRMED: "Jadwal sudah dikonfirmasi bengkel. Datang sekitar 10 menit sebelum jam booking.",
  CHECKED_IN: "Mobilmu sudah diterima di bengkel.",
  CANCELLED: "Booking ini dibatalkan dan slotnya sudah dilepas.",
  NO_SHOW: "Booking ini tercatat tidak datang.",
} as const;

export default async function BookingStatusPage({ params }: Props) {
  const { token } = await params;
  const booking = await getBookingByToken(token);
  if (!booking) notFound();

  const site = await getPublicSiteState();
  const active = booking.status === "PENDING" || booking.status === "CONFIRMED";
  const link = absoluteUrl(`/b/${token}`);
  const waNumber = site.business?.waNumber ?? null;
  const waLink = waNumber
    ? buildWaLink(waNumber, `Halo GBK Garage, saya sudah booking servis ${formatPlate(booking.plate)} dengan kode ${booking.code}. ${link}`)
    : null;
  const generation = site.generations.find((g) => g.code === booking.generation)?.label ?? null;
  const hours = site.schedule ? openingHoursRows(site.schedule) : [];
  const breaks = site.schedule ? breakRows(site.schedule) : [];
  const when = `${longDayDate(booking.slotStart)} pukul ${formatTime(booking.slotStart)} WIB`;

  return (
    <div className="mx-auto max-w-6xl px-4 pt-8 pb-20 sm:px-6 sm:pt-12">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-[13px] text-muted-foreground">Booking servis</p>
          <h1 className="mt-1 text-[28px] leading-tight font-semibold tracking-[-0.02em]">
            <span className="font-mono">{booking.code}</span>
          </h1>
          <StatusChip tone={BOOKING_STATUS_TONE[booking.status]} className="mt-3">
            {BOOKING_STATUS_LABEL[booking.status]}
          </StatusChip>
        </div>
        <div className="flex flex-col items-start gap-1.5 sm:items-end">
          <CopyButton value={null} label="Salin link booking" copiedLabel="Link tersalin" />
          <p className="text-xs text-muted-foreground">Simpan link ini untuk cek status booking.</p>
        </div>
      </div>

      <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-6">
          <section aria-labelledby="jadwal" className="rounded-md border bg-card">
            <div className="px-5 py-5">
              <h2 id="jadwal" className="text-[13px] text-muted-foreground">
                Jadwal
              </h2>
              <p className={`mt-1 text-[20px] leading-snug font-semibold ${active ? "" : "text-muted-foreground line-through decoration-1"}`}>
                {longDayDate(booking.slotStart)}
              </p>
              <p className="mt-0.5 flex items-center gap-1.5 text-sm text-muted-foreground">
                <ClockIcon className="size-3.5" aria-hidden />
                <span className="font-medium text-foreground tabular">{formatTime(booking.slotStart)} WIB</span> · slot {formatDuration(booking.slotMinutes)}
              </p>
              <div className="mt-4 flex flex-wrap items-center gap-2 text-sm">
                <PlateChip plate={booking.plate} className="text-[13px]" />
                <span className="text-muted-foreground">{generation ?? "Generasi belum diketahui"}</span>
              </div>
            </div>
            <p className="border-t px-5 py-3 text-sm text-pretty">{STATUS_NOTE[booking.status]}</p>
            {booking.status === "CANCELLED" && booking.cancelReason ? (
              <p className="border-t px-5 py-3 text-sm text-muted-foreground">Alasan: {booking.cancelReason}</p>
            ) : null}
            {active ? (
              <div className="flex flex-wrap gap-2 border-t px-5 py-4">
                <WaButton href={waLink} className="h-11" label="Kabari Bengkel via WA" />
                <Button asChild variant="outline" className="h-11">
                  <a href={`/b/${token}/kalender.ics`} download>
                    <CalendarPlusIcon aria-hidden /> Tambah ke Kalender
                  </a>
                </Button>
                {booking.canCancel ? <CancelBookingButton token={token} when={when} /> : null}
              </div>
            ) : null}
            {active && !waLink ? <p className="px-5 pb-4 text-[13px] text-muted-foreground">Nomor WhatsApp bengkel belum diatur.</p> : null}
            {active && !booking.canCancel ? (
              <p className="px-5 pb-4 text-[13px] text-muted-foreground">
                Pembatalan lewat link ini ditutup {formatDateTime(booking.cancelDeadline)}. Kalau berhalangan, kabari bengkel lewat WhatsApp.
              </p>
            ) : null}
          </section>

          {!active ? (
            <Alert>
              <CircleAlertIcon aria-hidden />
              <AlertTitle>Perlu servis di waktu lain?</AlertTitle>
              <AlertDescription>
                Pilih jadwal baru kapan saja.{" "}
                <Link href="/booking" className="font-medium text-foreground underline underline-offset-2">
                  Booking servis
                </Link>
              </AlertDescription>
            </Alert>
          ) : null}

          <section aria-labelledby="pekerjaan" className="rounded-md border bg-card">
            <h2 id="pekerjaan" className="flex items-center gap-2 border-b px-5 py-4 font-semibold">
              <WrenchIcon className="size-4" aria-hidden /> Yang Perlu Dikerjakan
            </h2>
            {booking.services.length > 0 ? (
              <ul className="divide-y">
                {booking.services.map((s) => (
                  <li key={s.name} className="px-5 py-3 text-sm">
                    {s.name}
                  </li>
                ))}
              </ul>
            ) : null}
            {booking.complaint ? (
              <div className="border-t px-5 py-4 text-sm first:border-t-0">
                <p className="font-medium">Keluhan</p>
                <p className="mt-1 text-pretty whitespace-pre-line text-muted-foreground">{booking.complaint}</p>
              </div>
            ) : null}
            <p className="border-t px-5 py-3 text-[13px] text-muted-foreground">
              Di bengkel, mobil diperiksa dulu. Hasil pemeriksaan berfoto dan estimasi biaya bisa kamu lihat dari HP, dan pekerjaan tambahan baru dikerjakan setelah kamu setujui.
            </p>
          </section>
        </div>

        <aside className="space-y-6">
          <section aria-labelledby="lokasi" className="rounded-md border bg-card p-5">
            <h2 id="lokasi" className="font-semibold">
              Lokasi Bengkel
            </h2>
            <p className="mt-3 flex items-start gap-2 text-sm text-muted-foreground">
              <MapPinIcon className="mt-0.5 size-4 shrink-0" aria-hidden />
              <span>
                <span className="font-medium text-foreground">{site.business?.fullName ?? "GBK Garage"}</span>
                <br />
                {site.business?.address ?? "Alamat bengkel"}
                {site.business?.city ? `, ${site.business.city}` : ""}
              </span>
            </p>
            {site.business?.mapsUrl ? (
              <Button asChild variant="outline" size="sm" className="mt-4">
                <a href={site.business.mapsUrl} target="_blank" rel="noopener noreferrer">
                  <NavigationIcon aria-hidden /> Buka di Google Maps
                </a>
              </Button>
            ) : null}
            {hours.length > 0 ? (
              <dl className="mt-4 space-y-1 border-t pt-4 text-[13px] text-muted-foreground">
                {hours.map((row) => (
                  <div key={row.label} className="flex justify-between gap-3">
                    <dt>{row.label}</dt>
                    <dd className="text-foreground tabular">{row.value}</dd>
                  </div>
                ))}
                {breaks.map((row) => (
                  <div key={`istirahat-${row.label}`} className="flex justify-between gap-3">
                    <dt>Istirahat {row.label}</dt>
                    <dd className="tabular">{row.value}</dd>
                  </div>
                ))}
              </dl>
            ) : null}
          </section>

          <section aria-labelledby="pemesan" className="rounded-md border bg-card p-5 text-sm">
            <h2 id="pemesan" className="font-semibold">
              Atas Nama
            </h2>
            <p className="mt-2 text-muted-foreground">{booking.customerName}</p>
          </section>
        </aside>
      </div>
    </div>
  );
}
