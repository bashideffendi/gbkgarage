import { BadgeCheckIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Forbidden } from "@/components/admin/forbidden";
import { ProofReview } from "@/components/admin/invoice/proof-review";
import { PageHeader } from "@/components/admin/page-header";
import { Button } from "@/components/ui/button";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { PlateChip } from "@/components/ui/plate-chip";
import { formatDateTime } from "@/lib/date";
import { formatRupiah } from "@/lib/money";
import { can } from "@/lib/rbac";
import { requireUser } from "@/lib/session";
import { listCashAccounts, listPendingProofs } from "@/modules/invoice/queries";
import { PAYMENT_METHOD_LABEL, remaining } from "@/modules/invoice/service";
import { mediaUrl } from "@/modules/media/service";

export const metadata: Metadata = { title: "Verifikasi pembayaran" };

export default async function PaymentsPage() {
  const user = await requireUser("/admin/pembayaran");
  if (!can(user.role, "payment.write")) return <Forbidden description="Verifikasi pembayaran dikerjakan Pemilik dan Admin." />;
  const [rows, accounts] = await Promise.all([listPendingProofs(user), listCashAccounts(user)]);
  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <PageHeader title="Verifikasi pembayaran" description="Cocokkan bukti dengan mutasi rekening atau riwayat QRIS sebelum menerima." />
      {rows.length === 0 ? (
        <Empty className="border">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <BadgeCheckIcon />
            </EmptyMedia>
            <EmptyTitle>Tidak ada bukti yang menunggu</EmptyTitle>
            <EmptyDescription>Bukti transfer dan QRIS dari pelanggan muncul di sini, dan kamu mendapat notifikasi saat ada yang baru.</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button asChild variant="outline">
              <Link href="/admin/nota?f=piutang">Lihat nota belum lunas</Link>
            </Button>
          </EmptyContent>
        </Empty>
      ) : (
        <ul className="space-y-3">
          {rows.map((r) => (
            <li key={r.id} className="space-y-3 rounded-md border bg-card p-4">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <Link href={`/admin/nota/${r.invoice.id}`} className="font-mono font-medium hover:underline">
                  {r.invoice.code}
                </Link>
                {r.invoice.workOrder ? <PlateChip plate={r.invoice.workOrder.vehicle.plate} /> : null}
                {r.invoice.order ? (
                  <Link href={`/admin/pesanan/${r.invoice.order.id}`} className="font-mono text-[13px] hover:underline">
                    Pesanan {r.invoice.order.code}
                  </Link>
                ) : null}
                <span className="text-sm text-muted-foreground">{r.invoice.customer?.name}</span>
                <span className="ml-auto text-[13px] text-muted-foreground">{formatDateTime(r.createdAt)}</span>
              </div>
              <p className="text-sm">
                {PAYMENT_METHOD_LABEL[r.method]} <strong className="tabular">{formatRupiah(r.amount)}</strong> dari {r.payerName ?? "pelanggan"} · sisa tagihan{" "}
                <span className="tabular">{formatRupiah(remaining(r.invoice.total, r.invoice.paidTotal))}</span>
              </p>
              <ProofReview paymentId={r.id} amount={r.amount} method={r.method} proof={r.proof ? { full: mediaUrl(r.proof.full), thumb: mediaUrl(r.proof.thumb) } : null} accounts={accounts} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
