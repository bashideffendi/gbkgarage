import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { InvoicePrint, type PrintFormat } from "@/components/print/invoice-print";
import { PrintToolbar } from "@/components/print/print-toolbar";
import { getPortalInvoicePrint } from "@/modules/invoice/queries";
import { getSetting } from "@/modules/settings/queries";
import { SETTING_KEYS, businessProfileSchema } from "@/modules/settings/schema";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Nota", robots: { index: false, follow: false } };

type Props = { params: Promise<{ token: string }>; searchParams: Promise<{ format?: string }> };

export default async function PortalInvoicePrintPage({ params, searchParams }: Props) {
  const { token } = await params;
  const { format: f } = await searchParams;
  const format: PrintFormat = f === "80" ? "80" : "a5";
  const [invoice, business] = await Promise.all([getPortalInvoicePrint(token), getSetting(SETTING_KEYS.business, businessProfileSchema)]);
  if (!invoice) notFound();
  return (
    <div className="px-4 py-6 print:p-0">
      <PrintToolbar basePath={`/s/${token}/nota`} format={format} back={{ href: `/s/${token}`, label: "Kembali" }} />
      <InvoicePrint invoice={invoice} format={format} business={business} />
    </div>
  );
}
