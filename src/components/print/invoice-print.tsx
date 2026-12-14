import QRCode from "qrcode";
import { absoluteUrl, siteConfig } from "@/config/site";
import { formatDateTime } from "@/lib/date";
import { formatRupiah } from "@/lib/money";
import { formatPhone } from "@/lib/phone";
import { formatPlate } from "@/lib/plate";
import { cn } from "@/lib/utils";
import { TERMS_SECTIONS } from "@/modules/content/legal";
import type { InvoicePrintData } from "@/modules/invoice/queries";
import { INVOICE_STATUS_LABEL, PAYMENT_METHOD_LABEL, lineTotal, remaining } from "@/modules/invoice/service";
import type { BusinessProfile } from "@/modules/settings/schema";

export type PrintFormat = "a5" | "80";

/** Nota cetak (SPEC 7.6): print CSS, A5 atau struk 80 mm. "Simpan sebagai PDF" lewat dialog cetak browser. */
export async function InvoicePrint({ invoice, format, business }: { invoice: InvoicePrintData; format: PrintFormat; business: BusinessProfile | null }) {
  const qr = invoice.workOrder ? await QRCode.toString(absoluteUrl(`/s/${invoice.workOrder.token}`), { type: "svg", margin: 0, errorCorrectionLevel: "M" }) : null;
  const left = remaining(invoice.total, invoice.paidTotal);
  const narrow = format === "80";
  const warranty = TERMS_SECTIONS.find((s) => s.title === "Garansi servis")?.body[0];
  return (
    <>
      {/* Ukuran kertas mengikuti format yang dipilih. */}
      <style>{`@media print { @page { size: ${narrow ? "80mm auto" : "A5 portrait"}; margin: ${narrow ? "3mm" : "10mm"}; } }`}</style>
      <article
        className={cn(
          "mx-auto bg-white text-black print:mx-0 print:border-0 print:p-0 print:shadow-none",
          narrow ? "w-[74mm] p-[3mm] font-mono text-[11px] leading-snug" : "w-full max-w-[148mm] border p-[8mm] text-[12px] leading-normal shadow-sm",
        )}
      >
        <header className={cn("flex gap-3", narrow ? "flex-col items-center text-center" : "items-start justify-between")}>
          <div>
            <p className={cn("font-bold", narrow ? "text-[13px]" : "text-[16px]")}>{business?.fullName ?? siteConfig.fullName}</p>
            <p>{business?.address ?? siteConfig.city}</p>
            {business?.waNumber ? <p>WA {formatPhone(business.waNumber)}</p> : null}
          </div>
          <div className={narrow ? "" : "text-right"}>
            <p className="font-bold">NOTA {invoice.code}</p>
            <p>{formatDateTime(invoice.issuedAt ?? invoice.createdAt)}</p>
            <p>{INVOICE_STATUS_LABEL[invoice.status]}</p>
          </div>
        </header>

        <dl className={cn("mt-3 grid gap-x-4 border-y border-black/60 py-2", narrow ? "grid-cols-1" : "grid-cols-2")}>
          {invoice.customer ? <Pair label="Pelanggan" value={invoice.customer.name} /> : null}
          {invoice.workOrder ? <Pair label="Plat" value={formatPlate(invoice.workOrder.vehicle.plate)} /> : null}
          {invoice.workOrder ? <Pair label="Odometer" value={`${invoice.workOrder.odometerIn.toLocaleString("id-ID")} km`} /> : null}
          {invoice.workOrder ? <Pair label="WO" value={invoice.workOrder.code} /> : null}
        </dl>

        <table className="mt-2 w-full border-collapse">
          <thead className={narrow ? "sr-only" : ""}>
            <tr className="border-b border-black/60 text-left">
              <th className="py-1 font-semibold">Item</th>
              <th className="py-1 text-right font-semibold">Qty</th>
              <th className="py-1 text-right font-semibold">Harga</th>
              <th className="py-1 text-right font-semibold">Jumlah</th>
            </tr>
          </thead>
          <tbody>
            {invoice.items.map((i) =>
              narrow ? (
                <tr key={i.id} className="align-top">
                  <td className="py-0.5" colSpan={4}>
                    <div>{i.description}</div>
                    <div className="flex justify-between">
                      <span>
                        {i.qty} × {formatRupiah(i.unitPrice)}
                        {i.discount > 0 ? ` −${formatRupiah(i.discount)}` : ""}
                      </span>
                      <span>{formatRupiah(lineTotal(i))}</span>
                    </div>
                  </td>
                </tr>
              ) : (
                <tr key={i.id} className="border-b border-black/15 align-top">
                  <td className="py-1 pr-2">
                    {i.description}
                    {i.discount > 0 ? <span className="block text-[10px]">diskon {formatRupiah(i.discount)}</span> : null}
                  </td>
                  <td className="py-1 text-right tabular-nums">{i.qty}</td>
                  <td className="py-1 text-right tabular-nums">{formatRupiah(i.unitPrice)}</td>
                  <td className="py-1 text-right tabular-nums">{formatRupiah(lineTotal(i))}</td>
                </tr>
              ),
            )}
          </tbody>
        </table>

        <dl className={cn("mt-2 space-y-0.5 border-t border-black/60 pt-2", narrow ? "" : "ml-auto w-1/2")}>
          <Sum label="Subtotal" value={formatRupiah(invoice.subtotal)} />
          {invoice.discount > 0 ? <Sum label="Diskon" value={`−${formatRupiah(invoice.discount)}`} /> : null}
          {invoice.pointsValue > 0 ? <Sum label="Tukar poin" value={`−${formatRupiah(invoice.pointsValue)}`} /> : null}
          <Sum label="Total" value={formatRupiah(invoice.total)} strong />
          {invoice.payments.map((p) => (
            <Sum key={p.id} label={`Bayar ${PAYMENT_METHOD_LABEL[p.method].toLowerCase()}`} value={formatRupiah(p.amount)} />
          ))}
          <Sum label="Sisa tagihan" value={formatRupiah(left)} strong />
        </dl>

        {invoice.note ? <p className="mt-2">Catatan: {invoice.note}</p> : null}

        <footer className={cn("mt-3 flex gap-3 border-t border-black/60 pt-2", narrow ? "flex-col items-center text-center" : "items-end justify-between")}>
          <p className={cn("text-[10px]", narrow ? "" : "max-w-[90mm]")}>{warranty ?? "Simpan nota ini sebagai bukti garansi."}</p>
          {qr ? (
            <div className="flex shrink-0 flex-col items-center gap-1">
              <div className="w-[22mm]" dangerouslySetInnerHTML={{ __html: qr }} />
              <span className="text-[9px]">Lacak servis & nota</span>
            </div>
          ) : null}
        </footer>
        <p className="mt-2 text-center text-[10px]">Terima kasih sudah servis di {business?.name ?? siteConfig.name}.</p>
      </article>
    </>
  );
}

function Pair({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex gap-2">
      <dt className="w-20 shrink-0">{label}</dt>
      <dd className="font-semibold">{value}</dd>
    </div>
  );
}

function Sum({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={cn("flex justify-between gap-2", strong && "font-bold")}>
      <dt>{label}</dt>
      <dd className="tabular-nums">{value}</dd>
    </div>
  );
}
