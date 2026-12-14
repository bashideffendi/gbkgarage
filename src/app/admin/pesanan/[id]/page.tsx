import { ArrowLeftIcon, MapPinIcon, ReceiptIcon, StoreIcon, TruckIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Forbidden } from "@/components/admin/forbidden";
import { ProofReview } from "@/components/admin/invoice/proof-review";
import { CancelOrderButton, OrderShareActions, OrderStepActions, ShippingForm } from "@/components/admin/order/order-actions";
import { StatusChip } from "@/components/ui/status-chip";
import { formatDateTime } from "@/lib/date";
import { FULFILLMENT_LABEL, ORDER_STATUS_LABEL, ORDER_STATUS_TONE } from "@/lib/labels";
import { formatRupiah } from "@/lib/money";
import { weightKg } from "@/lib/ongkir";
import { formatPhone } from "@/lib/phone";
import { can } from "@/lib/rbac";
import { requireUser } from "@/lib/session";
import { listCashAccounts } from "@/modules/invoice/queries";
import { INVOICE_STATUS_LABEL, INVOICE_STATUS_TONE, PAYMENT_METHOD_LABEL, PAYMENT_STATUS_LABEL } from "@/modules/invoice/service";
import { mediaUrl } from "@/modules/media/service";
import type { WaTemplateKey } from "@/modules/notify/templates";
import { getAdminOrder } from "@/modules/order/queries";

export const metadata: Metadata = { title: "Pesanan" };

type Props = { params: Promise<{ id: string }> };

export default async function OrderDetailPage({ params }: Props) {
  const { id } = await params;
  const user = await requireUser(`/admin/pesanan/${id}`);
  if (!can(user.role, "order.manage")) return <Forbidden description="Pesanan toko dikelola Pemilik dan Admin." />;
  const order = await getAdminOrder(id);
  if (!order) notFound();
  const canPay = can(user.role, "payment.write");
  const accounts = canPay ? await listCashAccounts(user) : [];
  const total = order.shippingCost === null ? null : order.itemsTotal + order.shippingCost;
  const needsShipping = order.status === "AWAITING_PAYMENT" && order.fulfillment === "SHIP";
  const pendingProofs = order.payments.filter((p) => p.status === "PENDING_REVIEW");
  const closed = ["COMPLETED", "CANCELLED", "EXPIRED"].includes(order.status);
  const paid = ["PROCESSING", "READY_FOR_PICKUP", "SHIPPED"].includes(order.status);
  const canCancel = !closed && order.status !== "SHIPPED" && (!paid || can(user.role, "invoice.void"));

  const waKeys: WaTemplateKey[] = [];
  if (order.status === "AWAITING_PAYMENT" && total !== null) waKeys.push("order_payment_ready");
  if (order.status === "AWAITING_PAYMENT" && order.rejectReason) waKeys.push("payment_rejected");
  if (order.status === "SHIPPED") waKeys.push("order_shipped");
  if (order.status === "READY_FOR_PICKUP") waKeys.push("order_ready_pickup");

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <Link href="/admin/pesanan" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeftIcon className="size-4" aria-hidden /> Semua pesanan
        </Link>
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2">
          <h1 className="font-mono text-xl font-semibold tracking-tight">{order.code}</h1>
          <StatusChip tone={ORDER_STATUS_TONE[order.status]}>{ORDER_STATUS_LABEL[order.status]}</StatusChip>
          <span className="inline-flex items-center gap-1 text-[13px] text-muted-foreground">
            {order.fulfillment === "SHIP" ? <TruckIcon className="size-3.5" aria-hidden /> : <StoreIcon className="size-3.5" aria-hidden />}
            {FULFILLMENT_LABEL[order.fulfillment]}
          </span>
        </div>
        <p className="mt-1 text-sm text-muted-foreground">
          {order.customer.name} · {formatPhone(order.customer.phone)} · dibuat {formatDateTime(order.createdAt)}
          {order.status === "AWAITING_PAYMENT" ? ` · batas bayar ${formatDateTime(order.expiresAt)}` : ""}
        </p>
        {order.rejectReason && order.status === "AWAITING_PAYMENT" ? (
          <p className="mt-2 rounded-md bg-attention-subtle px-3 py-2 text-sm">Bukti terakhir ditolak: {order.rejectReason}</p>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <OrderStepActions orderId={order.id} status={order.status} fulfillment={order.fulfillment} trackingNumber={order.trackingNumber} courier={order.courier} />
        {canCancel ? <CancelOrderButton orderId={order.id} code={order.code} paid={paid} /> : null}
      </div>

      {needsShipping ? (
        <section aria-labelledby="ongkir" className={order.shippingCost === null ? "space-y-3 rounded-md border border-attention/40 bg-attention-subtle/40 p-4" : "space-y-3 rounded-md border bg-card p-4"}>
          <h2 id="ongkir" className="text-sm font-semibold">
            {order.shippingCost === null ? "Isi ongkir supaya pelanggan bisa membayar" : "Ongkir"}
          </h2>
          <ShippingForm orderId={order.id} cost={order.shippingCost} courier={order.courier} service={order.courierService} weightKg={weightKg(order.weightGram)} />
          {order.shippingCost !== null ? <p className="text-[13px] text-muted-foreground">Mengubah ongkir menerbitkan nota baru dan memperpanjang batas bayar 24 jam.</p> : null}
        </section>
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

      <div className="grid gap-6 md:grid-cols-[minmax(0,1fr)_280px]">
        <section aria-labelledby="barang" className="overflow-hidden rounded-md border bg-card">
          <h2 id="barang" className="border-b px-4 py-3 text-sm font-semibold">
            Barang
          </h2>
          <ul className="divide-y">
            {order.items.map((i) => (
              <li key={i.id} className="flex items-start gap-3 px-4 py-2.5 text-sm">
                <span className="min-w-0 flex-1">
                  {i.nameSnapshot}
                  <span className="block font-mono text-[12px] text-muted-foreground">
                    {i.product.sku} · stok fisik {i.product.onHand}
                  </span>
                </span>
                <span className="text-muted-foreground tabular">
                  {i.qty} × {formatRupiah(i.unitPrice)}
                </span>
                <span className="w-24 text-right font-medium tabular">{formatRupiah(i.qty * i.unitPrice)}</span>
              </li>
            ))}
          </ul>
          <dl className="space-y-1.5 border-t px-4 py-3 text-sm">
            <div className="flex justify-between">
              <dt className="text-muted-foreground">Barang</dt>
              <dd className="tabular">{formatRupiah(order.itemsTotal)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-muted-foreground">Ongkir{order.courier ? ` (${[order.courier, order.courierService].filter(Boolean).join(" ").toUpperCase()})` : ""}</dt>
              <dd className="tabular">{order.shippingCost === null ? "Belum diisi" : formatRupiah(order.shippingCost)}</dd>
            </div>
            <div className="flex justify-between border-t pt-2 font-semibold">
              <dt>Total</dt>
              <dd className="tabular">{total === null ? "–" : formatRupiah(total)}</dd>
            </div>
          </dl>
          {order.status === "AWAITING_PAYMENT" || order.status === "PAYMENT_REVIEW" ? (
            <p className="border-t px-4 py-2 text-[12px] text-muted-foreground">{order.reservedActive} unit ditahan untuk pesanan ini sampai lunas atau kedaluwarsa.</p>
          ) : null}
        </section>

        <aside className="space-y-4">
          <section aria-labelledby="penerimaan" className="rounded-md border bg-card p-4 text-sm">
            <h2 id="penerimaan" className="flex items-center gap-2 font-semibold">
              <MapPinIcon className="size-4" aria-hidden /> {order.fulfillment === "SHIP" ? "Alamat kirim" : "Ambil di bengkel"}
            </h2>
            {order.address ? (
              <address className="mt-2 text-muted-foreground not-italic">
                <span className="font-medium text-foreground">{order.address.recipient}</span>
                <br />
                {order.address.address}
                <br />
                {order.address.city}
                {order.address.postalCode ? ` ${order.address.postalCode}` : ""}
              </address>
            ) : (
              <p className="mt-2 text-muted-foreground">Pelanggan datang ke bengkel.</p>
            )}
            {order.trackingNumber ? (
              <p className="mt-3">
                Resi <span className="font-mono font-medium">{order.trackingNumber}</span>
                {order.shippedAt ? <span className="block text-[12px] text-muted-foreground">Dikirim {formatDateTime(order.shippedAt)}</span> : null}
              </p>
            ) : null}
            {order.notes ? (
              <>
                <p className="mt-3 font-medium">Catatan pelanggan</p>
                <p className="mt-1 text-muted-foreground">{order.notes}</p>
              </>
            ) : null}
          </section>

          {order.invoice ? (
            <section aria-labelledby="nota" className="rounded-md border bg-card p-4 text-sm">
              <h2 id="nota" className="flex items-center gap-2 font-semibold">
                <ReceiptIcon className="size-4" aria-hidden /> Nota
              </h2>
              <div className="mt-2 flex items-center justify-between gap-2">
                <Link href={`/admin/nota/${order.invoice.id}`} className="font-mono font-medium hover:underline">
                  {order.invoice.code}
                </Link>
                <StatusChip tone={INVOICE_STATUS_TONE[order.invoice.status]}>{INVOICE_STATUS_LABEL[order.invoice.status]}</StatusChip>
              </div>
              {order.payments.length > 0 ? (
                <ul className="mt-3 space-y-1.5 text-[13px]">
                  {order.payments.map((p) => (
                    <li key={p.id} className="flex justify-between gap-2">
                      <span className="text-muted-foreground">
                        {PAYMENT_METHOD_LABEL[p.method]} · {PAYMENT_STATUS_LABEL[p.status]}
                        {p.rejectReason ? <span className="block">{p.rejectReason}</span> : null}
                      </span>
                      <span className="tabular">{formatRupiah(p.amount)}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-2 text-[13px] text-muted-foreground">Belum ada pembayaran.</p>
              )}
            </section>
          ) : null}
        </aside>
      </div>

      <section aria-labelledby="pelanggan-link" className="space-y-2">
        <h2 id="pelanggan-link" className="text-sm font-semibold">
          Pelanggan
        </h2>
        <OrderShareActions orderId={order.id} token={order.token} waKeys={waKeys} />
      </section>
    </div>
  );
}
