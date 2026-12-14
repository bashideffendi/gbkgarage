import { ClockIcon, CircleAlertIcon, LandmarkIcon, MapPinIcon, StoreIcon, TruckIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CopyButton } from "@/components/public/copy-button";
import { OrderPoll } from "@/components/portal/order-poll";
import { ProofForm } from "@/components/portal/invoice-payment";
import { ProductImage } from "@/components/public/store/product-card";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { StatusChip } from "@/components/ui/status-chip";
import { formatDateTime } from "@/lib/date";
import { FULFILLMENT_LABEL, ORDER_STATUS_LABEL, ORDER_STATUS_TONE, type OrderStatusKey } from "@/lib/labels";
import { formatRupiah } from "@/lib/money";
import { cn } from "@/lib/utils";
import { getOrderByToken, type PublicOrder } from "@/modules/order/queries";
import { getPublicSiteState, getSetting } from "@/modules/settings/queries";
import { SETTING_KEYS, bankSchema } from "@/modules/settings/schema";
import { breakRows, openingHoursRows } from "@/modules/settings/schedule-format";

// Halaman bertoken: selalu dinamis, tidak pernah di-cache atau diindeks (CLAUDE.md aturan 7).
export const dynamic = "force-dynamic";

type Props = { params: Promise<{ token: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { token } = await params;
  const order = await getOrderByToken(token);
  return { title: order ? `Pesanan ${order.code}` : "Pesanan", robots: { index: false, follow: false } };
}

function stepsFor(fulfillment: PublicOrder["fulfillment"]): OrderStatusKey[] {
  return ["AWAITING_PAYMENT", "PAYMENT_REVIEW", "PROCESSING", fulfillment === "SHIP" ? "SHIPPED" : "READY_FOR_PICKUP", "COMPLETED"];
}

const STEP_LABEL: Partial<Record<OrderStatusKey, string>> = {
  AWAITING_PAYMENT: "Pembayaran",
  PAYMENT_REVIEW: "Cek bukti bayar",
  PROCESSING: "Dikemas",
};

export default async function OrderPage({ params }: Props) {
  const { token } = await params;
  const order = await getOrderByToken(token);
  if (!order) notFound();

  const [site, bank] = await Promise.all([getPublicSiteState(), getSetting(SETTING_KEYS.bank, bankSchema)]);
  const steps = stepsFor(order.fulfillment);
  const current = steps.indexOf(order.status);
  const closed = order.status === "EXPIRED" || order.status === "CANCELLED";
  const total = order.shippingCost === null ? null : order.itemsTotal + order.shippingCost;
  const awaitingShipping = order.status === "AWAITING_PAYMENT" && order.shippingCost === null;
  const canPay = order.status === "AWAITING_PAYMENT" && total !== null && order.invoice !== null;
  const toPay = order.invoice ? Math.max(0, order.invoice.total - order.invoice.paidTotal) : 0;
  const sampleBank = site.sampleFlags.includes("bank");
  const hours = site.schedule ? openingHoursRows(site.schedule) : [];
  const breaks = site.schedule ? breakRows(site.schedule) : [];

  return (
    <div className="mx-auto max-w-6xl px-4 pt-8 pb-20 sm:px-6 sm:pt-12">
      {!closed && order.status !== "COMPLETED" ? <OrderPoll token={order.token} /> : null}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-[13px] text-muted-foreground">Pesanan sparepart · {formatDateTime(order.createdAt)}</p>
          <h1 className="mt-1 text-[28px] leading-tight font-semibold tracking-[-0.02em]">
            <span className="font-mono">{order.code}</span>
          </h1>
          <StatusChip tone={ORDER_STATUS_TONE[order.status]} className="mt-3">
            {awaitingShipping ? "Menunggu ongkir" : ORDER_STATUS_LABEL[order.status]}
          </StatusChip>
        </div>
        <div className="flex flex-col items-start gap-1.5 sm:items-end">
          <CopyButton value={null} label="Salin link pesanan" copiedLabel="Link tersalin" />
          <p className="text-xs text-muted-foreground">Simpan link ini untuk cek status pesanan.</p>
        </div>
      </div>

      {!closed ? (
        <div className="mt-8">
          <ol aria-label="Tahap pesanan" className="grid grid-cols-5 gap-1.5">
            {steps.map((step, i) => (
              <li key={step} aria-current={i === current ? "step" : undefined}>
                <span aria-hidden className={cn("block h-1 rounded-full", i <= current ? "bg-primary" : "bg-muted")} />
                <span className={cn("mt-2 hidden text-xs leading-tight sm:block", i <= current ? "font-medium text-foreground" : "text-muted-foreground")}>
                  {STEP_LABEL[step] ?? ORDER_STATUS_LABEL[step]}
                </span>
                <span className="sr-only sm:hidden">{STEP_LABEL[step] ?? ORDER_STATUS_LABEL[step]}</span>
              </li>
            ))}
          </ol>
          <p aria-hidden className="mt-2 text-[13px] sm:hidden">
            <span className="text-muted-foreground">
              Tahap {current + 1} dari {steps.length}:
            </span>{" "}
            <span className="font-medium">{STEP_LABEL[order.status] ?? ORDER_STATUS_LABEL[order.status]}</span>
          </p>
        </div>
      ) : (
        <Alert className="mt-8">
          <CircleAlertIcon aria-hidden />
          <AlertTitle>{order.status === "EXPIRED" ? "Batas waktu bayar sudah lewat" : "Pesanan dibatalkan"}</AlertTitle>
          <AlertDescription>
            {order.status === "EXPIRED" ? "Stok yang ditahan sudah dilepas. Buat pesanan baru dari toko kalau masih perlu." : "Pesanan ini tidak diproses."}{" "}
            <Link href="/toko" className="font-medium text-foreground underline underline-offset-2">
              Buka toko
            </Link>
          </AlertDescription>
        </Alert>
      )}

      <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-6">
          {awaitingShipping ? (
            <section aria-labelledby="ongkir" className="rounded-md border border-info/30 bg-info-subtle p-5">
              <h2 id="ongkir" className="flex items-center gap-2 font-semibold text-info">
                <TruckIcon className="size-4" aria-hidden /> Bengkel sedang menghitung ongkir
              </h2>
              <p className="mt-2 text-sm text-pretty">
                Ongkir akan diisi bengkel di halaman ini. Setelah itu total bayar dan cara bayar muncul di sini. Stok pesananmu ditahan sampai{" "}
                <span className="font-medium tabular">{formatDateTime(order.expiresAt)}</span>.
              </p>
            </section>
          ) : null}

          {order.status === "PAYMENT_REVIEW" ? (
            <section aria-labelledby="cek-bukti" className="rounded-md border border-info/30 bg-info-subtle p-5">
              <h2 id="cek-bukti" className="flex items-center gap-2 font-semibold text-info">
                <ClockIcon className="size-4" aria-hidden /> Bukti bayar sedang diperiksa
              </h2>
              <p className="mt-2 text-sm text-pretty">Stok pesananmu tetap ditahan. Halaman ini diperbarui otomatis begitu bengkel selesai memeriksa.</p>
            </section>
          ) : null}

          {canPay && order.rejectReason ? (
            <Alert variant="destructive">
              <CircleAlertIcon aria-hidden />
              <AlertTitle>Bukti bayar sebelumnya belum bisa diterima</AlertTitle>
              <AlertDescription>
                {order.rejectReason}. Kirim bukti yang benar sebelum <span className="font-medium tabular">{formatDateTime(order.expiresAt)}</span>.
              </AlertDescription>
            </Alert>
          ) : null}

          {canPay ? (
            <section aria-labelledby="cara-bayar" className="rounded-md border bg-card">
              <div className="border-b px-5 py-4">
                <h2 id="cara-bayar" className="font-semibold">
                  Cara bayar
                </h2>
                <p className="mt-1 flex items-center gap-1.5 text-sm text-muted-foreground">
                  <ClockIcon className="size-3.5" aria-hidden />
                  Bayar sebelum <span className="font-medium text-foreground tabular">{formatDateTime(order.expiresAt)}</span>
                </p>
              </div>
              <div className="px-5 py-4">
                <p className="text-sm text-muted-foreground">Jumlah transfer</p>
                <div className="mt-1 flex flex-wrap items-center gap-3">
                  <p className="text-[28px] font-semibold tracking-[-0.01em] tabular">{formatRupiah(toPay)}</p>
                  <CopyButton value={String(toPay)} label="Salin jumlah" />
                </div>
                {sampleBank ? (
                  <StatusChip tone="urgent" className="mt-3">
                    Rekening di bawah masih contoh. Jangan transfer.
                  </StatusChip>
                ) : null}
                {bank && bank.accounts.length > 0 ? (
                  <ul className="mt-4 divide-y rounded-md border">
                    {bank.accounts.map((acc) => (
                      <li key={`${acc.bank}-${acc.number}`} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                        <div className="flex items-center gap-3">
                          <LandmarkIcon className="size-4 text-muted-foreground" aria-hidden />
                          <div className="text-sm">
                            <p className="font-medium">{acc.bank}</p>
                            <p className="tabular">
                              {acc.number} <span className="text-muted-foreground">a.n. {acc.holder}</span>
                            </p>
                          </div>
                        </div>
                        <CopyButton value={acc.number} label="Salin nomor" />
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-4 text-sm text-muted-foreground">Rekening bengkel belum diatur. Tanyakan cara bayar ke bengkel.</p>
                )}
                <div className="mt-6">
                  <h3 className="text-sm font-semibold">Sudah bayar? Kirim buktinya</h3>
                  <p className="mt-1 text-[13px] text-muted-foreground">Kalau belum dibayar sampai batas waktu, pesanan kedaluwarsa dan stoknya dilepas.</p>
                  <div className="mt-3">
                    {order.invoice!.pendingProof ? (
                      <p className="rounded-md bg-muted px-4 py-3 text-sm">Bukti bayar sudah terkirim dan sedang diperiksa.</p>
                    ) : (
                      <ProofForm portal="o" token={order.token} invoiceId={order.invoice!.id} maxAmount={toPay} />
                    )}
                  </div>
                </div>
              </div>
            </section>
          ) : null}

          <section aria-labelledby="barang" className="rounded-md border bg-card">
            <h2 id="barang" className="border-b px-5 py-4 font-semibold">
              Barang
            </h2>
            <ul className="divide-y">
              {order.items.map((item) => (
                <li key={item.slug} className="flex items-center gap-4 px-5 py-3">
                  <ProductImage src={item.imageUrl} alt="" className="size-14 shrink-0 rounded-sm border" />
                  <div className="min-w-0 flex-1 text-sm">
                    <Link href={`/toko/p/${item.slug}`} className="font-medium hover:underline">
                      {item.name}
                    </Link>
                    <p className="text-muted-foreground tabular">
                      {item.qty} × {formatRupiah(item.unitPrice)}
                    </p>
                  </div>
                  <p className="shrink-0 text-sm font-medium tabular">{formatRupiah(item.qty * item.unitPrice)}</p>
                </li>
              ))}
            </ul>
            <dl className="space-y-2 border-t px-5 py-4 text-sm">
              <div className="flex justify-between gap-4">
                <dt className="text-muted-foreground">Harga barang</dt>
                <dd className="font-medium tabular">{formatRupiah(order.itemsTotal)}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-muted-foreground">Ongkir</dt>
                <dd className="font-medium tabular">{order.shippingCost === null ? <span className="font-normal text-muted-foreground">Belum diisi</span> : formatRupiah(order.shippingCost)}</dd>
              </div>
              <div className="flex justify-between gap-4 border-t pt-3 text-base">
                <dt className="font-semibold">Total</dt>
                <dd className="font-semibold tabular">{total === null ? "Menunggu ongkir" : formatRupiah(total)}</dd>
              </div>
            </dl>
          </section>
        </div>

        <aside className="space-y-6">
          <section aria-labelledby="penerimaan" className="rounded-md border bg-card p-5">
            <h2 id="penerimaan" className="flex items-center gap-2 font-semibold">
              {order.fulfillment === "SHIP" ? <TruckIcon className="size-4" aria-hidden /> : <StoreIcon className="size-4" aria-hidden />}
              {FULFILLMENT_LABEL[order.fulfillment]}
            </h2>
            {order.fulfillment === "SHIP" && order.address ? (
              <address className="mt-3 text-sm text-muted-foreground not-italic">
                <span className="font-medium text-foreground">{order.address.recipient}</span>
                <br />
                {order.address.address}
                <br />
                {order.address.city}
                {order.address.postalCode ? ` ${order.address.postalCode}` : ""}
              </address>
            ) : (
              <div className="mt-3 space-y-3 text-sm text-muted-foreground">
                <p className="flex items-start gap-2">
                  <MapPinIcon className="mt-0.5 size-4 shrink-0" aria-hidden />
                  <span>
                    {site.business?.address ?? "Alamat bengkel"}
                    {site.business?.city ? `, ${site.business.city}` : ""}
                  </span>
                </p>
                {hours.length > 0 ? (
                  <dl className="space-y-1 text-[13px]">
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
              </div>
            )}
            {order.courier ? (
              <p className="mt-4 text-sm text-muted-foreground">
                Kurir: <span className="font-medium text-foreground uppercase">{[order.courier, order.courierService].filter(Boolean).join(" ")}</span>
              </p>
            ) : null}
            {order.trackingNumber ? (
              <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
                <span>
                  Nomor resi: <span className="font-mono font-medium">{order.trackingNumber}</span>
                </span>
                <CopyButton value={order.trackingNumber} label="Salin resi" />
              </div>
            ) : null}
          </section>

          <section aria-labelledby="pemesan" className="rounded-md border bg-card p-5 text-sm">
            <h2 id="pemesan" className="font-semibold">
              Pemesan
            </h2>
            <p className="mt-2 text-muted-foreground">{order.customerName}</p>
            {order.notes ? (
              <>
                <p className="mt-4 font-medium">Catatan</p>
                <p className="mt-1 text-pretty text-muted-foreground">{order.notes}</p>
              </>
            ) : null}
          </section>
        </aside>
      </div>
    </div>
  );
}
