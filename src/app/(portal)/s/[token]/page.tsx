import { ChevronDownIcon, ClockIcon, PrinterIcon } from "lucide-react";
import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ProofForm } from "@/components/portal/invoice-payment";
import { EstimateApproval, PhotoStrip, TrackerPoll } from "@/components/portal/service-tracker";
import { CopyButton } from "@/components/public/copy-button";
import { WaButton } from "@/components/public/wa-button";
import { PlateChip } from "@/components/ui/plate-chip";
import { StatusChip } from "@/components/ui/status-chip";
import { absoluteUrl } from "@/config/site";
import { formatDateTime } from "@/lib/date";
import { formatRupiah } from "@/lib/money";
import { formatPlate } from "@/lib/plate";
import { cn } from "@/lib/utils";
import { buildWaLink } from "@/lib/wa";
import { INSPECTION_STATUS_LABEL, INSPECTION_STATUS_TONE } from "@/modules/inspection/service";
import { mediaUrl } from "@/modules/media/service";
import { getPortalInvoice } from "@/modules/invoice/queries";
import { INVOICE_STATUS_LABEL, INVOICE_STATUS_TONE, PAYMENT_METHOD_LABEL, PAYMENT_STATUS_LABEL, lineTotal } from "@/modules/invoice/service";
import { getPublicSiteState, getSetting } from "@/modules/settings/queries";
import { SETTING_KEYS, bankSchema } from "@/modules/settings/schema";
import { getWoByToken } from "@/modules/workorder/queries";
import { WO_PUBLIC_SENTENCE, WO_STATUS_TONE } from "@/modules/workorder/service";

// Halaman bertoken: selalu dinamis dan tidak diindeks (CLAUDE.md aturan 7).
export const dynamic = "force-dynamic";

type Props = { params: Promise<{ token: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { token } = await params;
  const wo = await getWoByToken(token);
  return { title: wo ? `Servis ${formatPlate(wo.vehicle.plate)}` : "Lacak servis", robots: { index: false, follow: false } };
}

const STEPS = ["QUEUED", "IN_PROGRESS", "READY", "DONE"] as const;
/** Periksa, persetujuan, menunggu part, dan cek akhir (data lama) masuk tahap Dikerjakan (D121). */
const STEP_OF: Partial<Record<string, (typeof STEPS)[number]>> = { INSPECTING: "IN_PROGRESS", AWAITING_APPROVAL: "IN_PROGRESS", WAITING_PARTS: "IN_PROGRESS", QC: "IN_PROGRESS" };

export default async function ServiceTrackerPage({ params }: Props) {
  const { token } = await params;
  const wo = await getWoByToken(token);
  if (!wo) notFound();
  const [site, invoice, bank] = await Promise.all([getPublicSiteState(), getPortalInvoice(token), getSetting(SETTING_KEYS.bank, bankSchema)]);
  const bankIsSample = site.sampleFlags.includes("bank");
  const waNumber = site.business?.waNumber ?? null;
  const waLink = waNumber ? buildWaLink(waNumber, `Halo GBK Garage, saya mau tanya servis ${formatPlate(wo.vehicle.plate)} (${wo.code}). ${absoluteUrl(`/s/${token}`)}`) : null;
  const stepIndex = STEPS.indexOf((STEP_OF[wo.status] ?? wo.status) as (typeof STEPS)[number]);
  const pendingEstimate = wo.estimates.find((e) => e.status === "SENT") ?? null;
  const answered = wo.estimates.filter((e) => e.status === "RESPONDED");
  const flagged = wo.inspection?.items.filter((i) => i.status === "URGENT" || i.status === "ATTENTION") ?? [];
  const good = wo.inspection?.items.filter((i) => i.status === "OK") ?? [];
  const photos = (list: Array<{ full: string; thumb: string }>) => list.map((p) => ({ full: mediaUrl(p.full, token), thumb: mediaUrl(p.thumb, token) }));

  return (
    <div className="mx-auto max-w-3xl px-4 pt-8 pb-20 sm:px-6 sm:pt-12">
      <TrackerPoll token={token} />
      <header className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <PlateChip plate={wo.vehicle.plate} className="text-[13px]" />
          <span className="font-mono text-[13px] text-muted-foreground">{wo.code}</span>
        </div>
        <h1 className="text-[26px] leading-tight font-semibold tracking-[-0.02em] text-balance">{WO_PUBLIC_SENTENCE[wo.status]}</h1>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
          <StatusChip tone={WO_STATUS_TONE[wo.status]}>Diperbarui {formatDateTime(wo.statusAt)}</StatusChip>
          {wo.promisedAt && wo.status !== "DONE" && wo.status !== "CANCELLED" ? (
            <span className="inline-flex items-center gap-1">
              <ClockIcon className="size-3.5" aria-hidden /> Perkiraan selesai {formatDateTime(wo.promisedAt)}
            </span>
          ) : null}
        </div>
        {wo.status !== "CANCELLED" ? (
          <ol aria-label="Tahap servis" className="flex gap-1 pt-1">
            {STEPS.map((s, i) => (
              <li key={s} aria-current={i === stepIndex ? "step" : undefined} className={cn("h-1.5 flex-1 rounded-full", i <= stepIndex ? "bg-primary" : "bg-muted")}>
                <span className="sr-only">{WO_PUBLIC_SENTENCE[s]}</span>
              </li>
            ))}
          </ol>
        ) : null}
        <div className="flex flex-wrap gap-2 pt-1">
          <WaButton href={waLink} className="h-11" label="Tanya Bengkel via WA" />
          <CopyButton value={null} label="Salin link" copiedLabel="Link tersalin" />
        </div>
      </header>

      {invoice ? (
        <section aria-labelledby="nota" className="mt-10 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="nota" className="text-lg font-semibold">
              Nota {invoice.code}
            </h2>
            <StatusChip tone={INVOICE_STATUS_TONE[invoice.status]}>{INVOICE_STATUS_LABEL[invoice.status]}</StatusChip>
          </div>
          <div className="overflow-hidden rounded-md border bg-card">
            <ul className="divide-y">
              {invoice.items.map((i) => (
                <li key={i.id} className="flex items-start gap-3 px-4 py-2.5 text-sm">
                  <span className="min-w-0 flex-1">
                    {i.description}
                    {i.qty > 1 ? <span className="text-muted-foreground"> × {i.qty}</span> : null}
                  </span>
                  <span className="tabular">{formatRupiah(lineTotal(i))}</span>
                </li>
              ))}
            </ul>
            <dl className="space-y-1 border-t px-4 py-3 text-sm">
              {invoice.discount > 0 ? <Row label="Diskon" value={`−${formatRupiah(invoice.discount)}`} /> : null}
              {invoice.pointsValue > 0 ? <Row label="Tukar poin" value={`−${formatRupiah(invoice.pointsValue)}`} /> : null}
              <Row label="Total" value={formatRupiah(invoice.total)} strong />
              {invoice.paidTotal > 0 ? <Row label="Sudah dibayar" value={formatRupiah(invoice.paidTotal)} /> : null}
              {invoice.remaining > 0 ? <Row label="Sisa tagihan" value={formatRupiah(invoice.remaining)} strong /> : null}
            </dl>
          </div>
          {invoice.payments.length > 0 ? (
            <ul className="space-y-1 text-sm">
              {invoice.payments.map((p) => (
                <li key={p.id} className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="tabular">{formatRupiah(p.amount)}</span>
                  <span className="text-muted-foreground">{PAYMENT_METHOD_LABEL[p.method]} · {formatDateTime(p.createdAt)}</span>
                  <StatusChip tone={p.status === "ACCEPTED" ? "ok" : p.status === "REJECTED" ? "urgent" : "attention"}>{PAYMENT_STATUS_LABEL[p.status]}</StatusChip>
                  {p.status === "REJECTED" && p.rejectReason ? <span className="w-full text-[13px] text-urgent">Alasan: {p.rejectReason}</span> : null}
                </li>
              ))}
            </ul>
          ) : null}
          {invoice.remaining > 0 ? (
            <div className="space-y-3">
              <h3 className="text-base font-semibold">Cara Bayar</h3>
              <p className="text-sm text-muted-foreground">Bayar tunai di bengkel, atau transfer/QRIS lalu unggah bukti bayarnya di bawah.</p>
              {bankIsSample ? (
                <p className="rounded-md bg-attention-subtle px-3 py-2 text-sm font-medium text-attention">CONTOH, jangan transfer. Rekening bengkel belum diatur.</p>
              ) : null}
              <ul className="grid gap-2 sm:grid-cols-2">
                {(bank?.accounts ?? []).map((a) => (
                  <li key={`${a.bank}-${a.number}`} className="flex items-center justify-between gap-3 rounded-md border bg-card px-4 py-3">
                    <div className="min-w-0 text-sm">
                      <p className="font-medium">{a.bank}</p>
                      <p className="font-mono tabular">{a.number}</p>
                      <p className="text-[12px] text-muted-foreground">a.n. {a.holder}</p>
                    </div>
                    {bankIsSample ? null : <CopyButton value={a.number} label="Salin" />}
                  </li>
                ))}
              </ul>
              {bank?.qrisMediaKey ? (
                // eslint-disable-next-line @next/next/no-img-element -- gambar QRIS statis dari bucket
                <img src={mediaUrl(bank.qrisMediaKey)} alt="Kode QRIS bengkel" className="mx-auto w-56 rounded-md border bg-white p-2" />
              ) : bankIsSample ? (
                <div className="mx-auto grid size-56 place-items-center rounded-md border border-dashed text-sm font-semibold text-muted-foreground">QRIS CONTOH</div>
              ) : null}
              {invoice.remaining - invoice.pendingAmount > 0 ? (
                <ProofForm token={token} invoiceId={invoice.id} maxAmount={invoice.remaining - invoice.pendingAmount} />
              ) : (
                <p className="rounded-md bg-info-subtle px-4 py-3 text-sm text-info">Bukti bayar kamu sedang diperiksa bengkel.</p>
              )}
            </div>
          ) : null}
          <Link href={`/s/${token}/nota`} className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium underline-offset-4 hover:underline">
            <PrinterIcon className="size-4" aria-hidden /> Cetak atau simpan nota (PDF)
          </Link>
        </section>
      ) : null}

      {pendingEstimate ? (
        <section aria-labelledby="estimasi" className="mt-10 space-y-3">
          <div>
            <h2 id="estimasi" className="text-lg font-semibold">
              Persetujuan Pekerjaan
            </h2>
            <p className="text-sm text-pretty text-muted-foreground">
              Centang pekerjaan yang kamu setujui. Yang tidak dicentang tidak akan dikerjakan, dan harga bisa ditanyakan dulu lewat WA.
            </p>
          </div>
          <EstimateApproval
            token={token}
            estimateId={pendingEstimate.id}
            items={pendingEstimate.items.map((i) => ({ id: i.id, description: i.description, qty: i.qty, unitPrice: i.unitPrice, priority: i.priority, kind: i.kind }))}
          />
        </section>
      ) : null}

      {answered.length > 0 ? (
        <section aria-labelledby="disetujui" className="mt-10 space-y-3">
          <h2 id="disetujui" className="text-lg font-semibold">
            Pekerjaan yang Kamu Setujui
          </h2>
          {answered.map((e) => (
            <div key={e.id} className="overflow-hidden rounded-md border bg-card">
              <ul className="divide-y">
                {e.items.map((i) => (
                  <li key={i.id} className={cn("flex items-center gap-3 px-4 py-2.5 text-sm", i.decision !== "APPROVED" && "text-muted-foreground")}>
                    <span className="min-w-0 flex-1">{i.description}</span>
                    <span className={cn("tabular", i.decision !== "APPROVED" && "line-through decoration-1")}>{formatRupiah((i.unitPrice ?? 0) * i.qty)}</span>
                  </li>
                ))}
              </ul>
              <p className="flex justify-between border-t px-4 py-2.5 text-sm">
                <span className="text-muted-foreground">
                  {e.responderName ? `Disetujui ${e.responderName}` : "Disetujui"}
                  {e.respondedAt ? `, ${formatDateTime(e.respondedAt)}` : ""}
                </span>
                <strong className="tabular">{formatRupiah(e.totals.approved)}</strong>
              </p>
            </div>
          ))}
        </section>
      ) : null}

      {wo.inspection ? (
        <section aria-labelledby="inspeksi" className="mt-10 space-y-3">
          <h2 id="inspeksi" className="text-lg font-semibold">
            Hasil Pemeriksaan
          </h2>
          <div className="grid grid-cols-3 gap-2 text-center">
            <Count tone="urgent" value={wo.inspection.summary.urgent} label="Segera ditangani" />
            <Count tone="attention" value={wo.inspection.summary.attention} label="Perlu perhatian" />
            <Count tone="ok" value={wo.inspection.summary.ok} label="Baik" />
          </div>
          {flagged.length > 0 ? (
            <ul className="divide-y rounded-md border bg-card">
              {flagged.map((i) => (
                <li key={i.id} className="px-4 py-3">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-medium">{i.label}</p>
                    <StatusChip tone={INSPECTION_STATUS_TONE[i.status]}>{INSPECTION_STATUS_LABEL[i.status]}</StatusChip>
                  </div>
                  {i.measurement || i.note ? (
                    <p className="mt-1 text-sm text-muted-foreground">
                      {i.measurement ? <span className="tabular">{i.measurement}</span> : null}
                      {i.measurement && i.note ? " · " : null}
                      {i.note}
                    </p>
                  ) : null}
                  <PhotoStrip photos={photos(i.photos)} label={i.label} />
                </li>
              ))}
            </ul>
          ) : null}
          {good.length > 0 ? (
            <details className="group rounded-md border bg-card">
              <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between px-4 text-sm">
                {good.length} item dalam kondisi baik
                <ChevronDownIcon className="size-4 transition-transform group-open:rotate-180" aria-hidden />
              </summary>
              <ul className="divide-y border-t">
                {good.map((i) => (
                  <li key={i.id} className="px-4 py-2 text-sm">
                    {i.label}
                    {i.note ? <span className="text-muted-foreground"> · {i.note}</span> : null}
                    <PhotoStrip photos={photos(i.photos)} label={i.label} />
                  </li>
                ))}
              </ul>
            </details>
          ) : null}
        </section>
      ) : null}

      <section aria-labelledby="riwayat" className="mt-10 space-y-3">
        <h2 id="riwayat" className="text-lg font-semibold">
          Riwayat
        </h2>
        <ol className="space-y-3 border-l pl-4">
          {wo.events.map((e) => (
            <li key={e.id} className="relative text-sm">
              <span className="absolute top-1.5 -left-[21px] size-2 rounded-full bg-primary/60" aria-hidden />
              <p>{e.type === "STATUS" && e.toStatus ? WO_PUBLIC_SENTENCE[e.toStatus] : e.note}</p>
              {e.type === "STATUS" && e.note ? <p className="text-muted-foreground">{e.note}</p> : null}
              <p className="text-[12px] text-muted-foreground">{formatDateTime(e.at)}</p>
            </li>
          ))}
        </ol>
        <p className="text-[13px] text-muted-foreground">
          Halo {wo.customerFirstName}, halaman ini diperbarui otomatis. Keluhan awal: &ldquo;{wo.complaint}&rdquo; · odometer {wo.odometerIn.toLocaleString("id-ID")} km.
        </p>
      </section>
    </div>
  );
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className={cn("tabular", strong && "font-semibold")}>{value}</dd>
    </div>
  );
}

function Count({ tone, value, label }: { tone: "urgent" | "attention" | "ok"; value: number; label: string }) {
  const cls = { urgent: "bg-urgent-subtle text-urgent", attention: "bg-attention-subtle text-attention", ok: "bg-ok-subtle text-ok" }[tone];
  return (
    <div className={cn("rounded-md px-2 py-3", cls)}>
      <p className="text-2xl font-semibold tabular">{value}</p>
      <p className="text-[12px]">{label}</p>
    </div>
  );
}
