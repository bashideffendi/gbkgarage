import { CalendarCheckIcon, GaugeIcon, ReceiptTextIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import QRCode from "qrcode";
import { Button } from "@/components/ui/button";
import { PlateChip } from "@/components/ui/plate-chip";
import { StatusChip } from "@/components/ui/status-chip";
import { absoluteUrl } from "@/config/site";
import { formatDate, formatDateShort, wibDateKey } from "@/lib/date";
import { formatRupiah } from "@/lib/money";
import { getCardByToken } from "@/modules/crm/portal";
import { serviceIntervalText } from "@/modules/crm/service";
import { WO_STATUS_LABEL, WO_STATUS_TONE } from "@/modules/workorder/service";

// Halaman bertoken: selalu dinamis dan tidak diindeks (CLAUDE.md aturan 7).
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Kartu pelanggan", robots: { index: false, follow: false } };

type Props = { params: Promise<{ token: string }> };

export default async function CustomerCardPage({ params }: Props) {
  const { token } = await params;
  const card = await getCardByToken(token);
  if (!card) notFound();
  // QR berisi link kartu ini: ditunjukkan di bengkel, discan pakai kamera HP mana pun.
  const qr = await QRCode.toString(absoluteUrl(`/k/${token}`), { type: "svg", margin: 0, errorCorrectionLevel: "M" });
  const today = wibDateKey(new Date());

  return (
    <div className="mx-auto max-w-3xl space-y-8 px-4 pt-8 pb-20 sm:px-6 sm:pt-12">
      <header className="flex flex-wrap items-start justify-between gap-6 rounded-xl border bg-card p-5 sm:p-6">
        <div className="min-w-0 space-y-3">
          <p className="text-[13px] font-medium text-muted-foreground">Kartu pelanggan GBK Garage</p>
          <h1 className="text-2xl font-semibold tracking-tight">{card.name}</h1>
          <div>
            <p className="text-[13px] text-muted-foreground">Poin kamu</p>
            <p className="text-3xl font-semibold tabular">{card.points.toLocaleString("id-ID")}</p>
            <p className="text-[13px] text-muted-foreground">senilai {formatRupiah(card.pointValue)} potongan di nota berikutnya</p>
          </div>
        </div>
        <figure className="w-28 shrink-0 text-center sm:w-32">
          <div className="rounded-md bg-white p-2 [&_svg]:h-auto [&_svg]:w-full" role="img" aria-label="QR kartu pelanggan" dangerouslySetInnerHTML={{ __html: qr }} />
          <figcaption className="mt-1.5 text-[11px] text-muted-foreground">Tunjukkan di bengkel</figcaption>
        </figure>
      </header>

      {card.vehicles.length === 0 ? (
        <p className="rounded-md border bg-card px-4 py-8 text-center text-sm text-muted-foreground">Belum ada kendaraan tercatat. Kendaraan muncul setelah booking atau servis pertama.</p>
      ) : (
        card.vehicles.map((v) => (
          <section key={v.id} aria-labelledby={`v-${v.id}`} className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <h2 id={`v-${v.id}`} className="sr-only">
                Kendaraan {v.plate}
              </h2>
              <PlateChip plate={v.plate} className="text-[13px]" />
              <span className="text-sm text-muted-foreground">{[v.generation, v.year].filter(Boolean).join(" · ")}</span>
            </div>
            <dl className="grid gap-3 sm:grid-cols-2">
              <div className="flex gap-3 rounded-md border bg-card p-4">
                <CalendarCheckIcon className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />
                <div>
                  <dt className="text-[13px] text-muted-foreground">Perkiraan servis berikutnya</dt>
                  <dd className="font-medium">
                    {v.next ? formatDate(new Date(`${v.next.dueDate}T00:00:00+07:00`)) : "Belum ada riwayat servis"}
                    {v.next && v.next.dueDate < today ? <StatusChip tone="attention" className="ml-2">Sudah waktunya</StatusChip> : null}
                  </dd>
                  {v.next ? (
                    <dd className="text-[12px] text-muted-foreground">
                      {v.next.basis === "km" ? "Berdasarkan jarak tempuh harianmu" : `Tiap ${serviceIntervalText()}, mana yang lebih dulu`}
                      {v.next.estimatedKm ? ` · sekitar ${v.next.estimatedKm.toLocaleString("id-ID")} km` : ""}
                    </dd>
                  ) : null}
                </div>
              </div>
              <div className="flex gap-3 rounded-md border bg-card p-4">
                <GaugeIcon className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />
                <div>
                  <dt className="text-[13px] text-muted-foreground">Odometer terakhir</dt>
                  <dd className="font-medium tabular">{v.lastOdometer ? `${v.lastOdometer.toLocaleString("id-ID")} km` : "—"}</dd>
                  {v.lastServiceAt ? <dd className="text-[12px] text-muted-foreground">Servis terakhir {formatDateShort(v.lastServiceAt)}</dd> : null}
                </div>
              </div>
            </dl>
            {v.history.length ? (
              <ol className="divide-y rounded-md border bg-card text-sm" aria-label={`Riwayat servis ${v.plate}`}>
                {v.history.map((w) => (
                  <li key={w.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5">
                    <ReceiptTextIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                    <span className="tabular">{formatDateShort(w.createdAt)}</span>
                    <span className="min-w-0 flex-1 truncate text-muted-foreground">{w.complaint}</span>
                    <StatusChip tone={WO_STATUS_TONE[w.status]}>{WO_STATUS_LABEL[w.status]}</StatusChip>
                    {w.trackToken ? (
                      <Link href={`/s/${w.trackToken}`} className="text-[13px] text-primary hover:underline">
                        Detail
                      </Link>
                    ) : null}
                  </li>
                ))}
              </ol>
            ) : null}
          </section>
        ))
      )}

      <div className="flex flex-wrap items-center gap-3 rounded-md border bg-card p-4 text-sm">
        <p className="min-w-0 flex-1 text-muted-foreground">Sudah waktunya servis? Pilih jam yang masih kosong.</p>
        <Button asChild>
          <Link href="/booking">Booking Servis</Link>
        </Button>
      </div>
      <p className="text-center text-[12px] text-muted-foreground">Link ini khusus untuk kamu. Jangan dibagikan.</p>
    </div>
  );
}
