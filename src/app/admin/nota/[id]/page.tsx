import { ArrowLeftIcon, ExternalLinkIcon, PrinterIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Forbidden } from "@/components/admin/forbidden";
import { AddInvoiceItem, DraftFooter, DraftItemRow, RecordPaymentButton, VoidInvoiceButton } from "@/components/admin/invoice/invoice-editor";
import { ProofReview } from "@/components/admin/invoice/proof-review";
import { Button } from "@/components/ui/button";
import { PlateChip } from "@/components/ui/plate-chip";
import { StatusChip } from "@/components/ui/status-chip";
import { formatDateTime } from "@/lib/date";
import { formatRupiah } from "@/lib/money";
import { can } from "@/lib/rbac";
import { requireUser } from "@/lib/session";
import { cn } from "@/lib/utils";
import { listCatalogPicks } from "@/modules/catalog/queries";
import { getInvoice, listCashAccounts } from "@/modules/invoice/queries";
import { INVOICE_STATUS_LABEL, INVOICE_STATUS_TONE, PAYMENT_METHOD_LABEL, PAYMENT_STATUS_LABEL, lineTotal } from "@/modules/invoice/service";
import { mediaUrl } from "@/modules/media/service";

export const metadata: Metadata = { title: "Nota" };

type Props = { params: Promise<{ id: string }> };

export default async function InvoicePage({ params }: Props) {
  const { id } = await params;
  const user = await requireUser(`/admin/nota/${id}`);
  if (!can(user.role, "invoice.read")) return <Forbidden description="Nota dikelola Pemilik dan Admin." />;
  const inv = await getInvoice(user, id);
  if (!inv) notFound();
  const isDraft = inv.status === "DRAFT";
  const open = inv.status === "UNPAID" || inv.status === "PARTIAL";
  const canPay = can(user.role, "payment.write");
  const [picks, accounts] = await Promise.all([isDraft ? listCatalogPicks(user) : Promise.resolve([]), canPay ? listCashAccounts(user) : Promise.resolve([])]);
  const woNotReady = inv.workOrder && !["READY", "DONE"].includes(inv.workOrder.status);
  const pendingProofs = inv.payments.filter((p) => p.status === "PENDING_REVIEW");
  const costTotal = inv.showCost ? inv.items.reduce((s, i) => s + (i.unitCostSnapshot ?? 0) * i.qty, 0) : null;

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <Link href={inv.workOrder ? `/admin/wo/${inv.workOrder.id}` : "/admin/nota"} className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeftIcon className="size-4" aria-hidden /> {inv.workOrder ? inv.workOrder.code : "Semua nota"}
        </Link>
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2">
          <h1 className="font-mono text-xl font-semibold tracking-tight">{inv.code}</h1>
          {inv.workOrder ? <PlateChip plate={inv.workOrder.vehicle.plate} /> : null}
          <StatusChip tone={INVOICE_STATUS_TONE[inv.status]}>{INVOICE_STATUS_LABEL[inv.status]}</StatusChip>
          <span className="text-[13px] text-muted-foreground">{inv.source === "COUNTER" ? "Penjualan kasir" : "Nota servis"}</span>
        </div>
        <p className="mt-1 text-sm text-muted-foreground">
          {inv.customer ? inv.customer.name : "Pelanggan umum"}
          {inv.issuedAt ? ` · terbit ${formatDateTime(inv.issuedAt)}` : ` · dibuat ${formatDateTime(inv.createdAt)}`}
          {inv.workOrder?.pickedUpUnpaid ? " · mobil diambil sebelum lunas" : ""}
        </p>
        {inv.status === "VOID" ? <p className="mt-2 rounded-md bg-urgent-subtle px-3 py-2 text-sm text-urgent">Dibatalkan {inv.voidedAt ? formatDateTime(inv.voidedAt) : ""}: {inv.voidReason}</p> : null}
      </div>

      {!isDraft && inv.status !== "VOID" ? (
        <div className="flex flex-wrap gap-2">
          {open && canPay ? <RecordPaymentButton invoiceId={inv.id} remaining={inv.remaining} accounts={accounts} /> : null}
          <Button variant="outline" asChild>
            <Link href={`/admin/nota/${inv.id}/cetak`}>
              <PrinterIcon aria-hidden /> Cetak
            </Link>
          </Button>
          {inv.workOrder ? (
            <Button variant="outline" asChild>
              <Link href={`/s/${inv.workOrder.token}`} target="_blank">
                <ExternalLinkIcon aria-hidden /> Halaman Pelanggan
              </Link>
            </Button>
          ) : null}
        </div>
      ) : null}

      {pendingProofs.length > 0 && canPay ? (
        <section aria-labelledby="bukti" className="space-y-2 rounded-md border border-attention/40 bg-attention-subtle/40 p-4">
          <h2 id="bukti" className="text-sm font-semibold">
            Bukti Bayar Menunggu Diperiksa
          </h2>
          {pendingProofs.map((p) => (
            <div key={p.id} className="space-y-2">
              <p className="text-sm">
                {PAYMENT_METHOD_LABEL[p.method]} {formatRupiah(p.amount)} dari {p.payerName ?? "pelanggan"} · {formatDateTime(p.createdAt)}
              </p>
              <ProofReview paymentId={p.id} amount={p.amount} method={p.method} proof={p.proof ? { full: mediaUrl(p.proof.full), thumb: mediaUrl(p.proof.thumb) } : null} accounts={accounts} />
            </div>
          ))}
        </section>
      ) : null}

      <section aria-labelledby="rincian" className="space-y-3">
        <h2 id="rincian" className="text-base font-semibold">
          Rincian
        </h2>
        <div className="overflow-hidden rounded-md border bg-card">
          {inv.items.length === 0 ? (
            <p className="px-4 py-6 text-center text-sm text-muted-foreground">Belum ada item. Tambahkan jasa atau part di bawah.</p>
          ) : (
            <ul className="divide-y">
              {inv.items.map((i) =>
                isDraft ? (
                  <DraftItemRow key={i.id} item={i} />
                ) : (
                  <li key={i.id} className="flex items-start gap-3 px-4 py-2.5 text-sm">
                    <span className="min-w-0 flex-1">
                      {i.description}
                      <span className="text-muted-foreground">
                        {" "}
                        · {i.qty} × {formatRupiah(i.unitPrice)}
                        {i.discount > 0 ? ` − ${formatRupiah(i.discount)}` : ""}
                      </span>
                      {i.unitCostSnapshot !== null ? <span className="block text-[12px] text-muted-foreground">Modal {formatRupiah(i.unitCostSnapshot)}/unit</span> : null}
                    </span>
                    <span className="tabular">{formatRupiah(lineTotal(i))}</span>
                  </li>
                ),
              )}
            </ul>
          )}
          {isDraft ? <AddInvoiceItem invoiceId={inv.id} picks={picks} /> : null}
          <dl className="space-y-1 border-t px-4 py-3 text-sm">
            <Row label="Subtotal" value={formatRupiah(inv.subtotal)} />
            {inv.discount > 0 ? <Row label="Diskon" value={`−${formatRupiah(inv.discount)}`} /> : null}
            {inv.pointsValue > 0 ? <Row label={`Tukar ${inv.pointsRedeemed.toLocaleString("id-ID")} poin`} value={`−${formatRupiah(inv.pointsValue)}`} /> : null}
            <Row label="Total" value={formatRupiah(inv.total)} strong />
            {!isDraft ? <Row label="Sudah dibayar" value={formatRupiah(inv.paidTotal)} /> : null}
            {open ? <Row label="Sisa tagihan" value={formatRupiah(inv.remaining)} strong /> : null}
            {costTotal !== null && !isDraft ? <Row label="Laba kotor (khusus pemilik)" value={formatRupiah(inv.total - costTotal)} /> : null}
          </dl>
        </div>
        {isDraft ? (
          <>
            {woNotReady ? <p className="rounded-md bg-info-subtle px-3 py-2 text-sm text-info">Nota servis bisa terbit setelah WO berstatus Siap diambil.</p> : null}
            <DraftFooter
              invoiceId={inv.id}
              discount={inv.discount}
              pointsRedeemed={inv.pointsRedeemed}
              pointBalance={inv.pointBalance}
              note={inv.note ?? ""}
              hasCustomer={!!inv.customer}
              canIssue={inv.items.length > 0 && !woNotReady}
            />
          </>
        ) : null}
      </section>

      {inv.payments.length > 0 ? (
        <section aria-labelledby="pembayaran" className="space-y-2">
          <h2 id="pembayaran" className="text-base font-semibold">
            Pembayaran
          </h2>
          <ul className="divide-y rounded-md border bg-card text-sm">
            {inv.payments.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5">
                <span className="tabular font-medium">{formatRupiah(p.amount)}</span>
                <span className="text-muted-foreground">
                  {PAYMENT_METHOD_LABEL[p.method]}
                  {p.account ? ` → ${p.account.name}` : ""} · {formatDateTime(p.createdAt)} · {p.submittedBy === "CUSTOMER" ? "dari pelanggan" : "dicatat staf"}
                </span>
                <StatusChip tone={p.status === "ACCEPTED" ? "ok" : p.status === "REJECTED" ? "urgent" : "attention"} className={cn("ml-auto")}>
                  {PAYMENT_STATUS_LABEL[p.status]}
                </StatusChip>
                {p.rejectReason ? <span className="w-full text-[13px] text-muted-foreground">Alasan: {p.rejectReason}</span> : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {can(user.role, "invoice.void") && inv.status !== "VOID" ? (
        <div className="flex justify-end border-t pt-4">
          <VoidInvoiceButton invoiceId={inv.id} code={inv.code} issued={!isDraft} hasParts={inv.items.some((i) => i.kind === "PART")} />
        </div>
      ) : null}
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
