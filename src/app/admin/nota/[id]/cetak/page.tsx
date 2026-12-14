import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { InvoicePrint, type PrintFormat } from "@/components/print/invoice-print";
import { PrintToolbar } from "@/components/print/print-toolbar";
import { requireUser } from "@/lib/session";
import { getInvoicePrint } from "@/modules/invoice/queries";
import { getSetting } from "@/modules/settings/queries";
import { SETTING_KEYS, businessProfileSchema } from "@/modules/settings/schema";

export const metadata: Metadata = { title: "Cetak nota" };

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ format?: string }> };

export default async function InvoicePrintPage({ params, searchParams }: Props) {
  const { id } = await params;
  const { format: f } = await searchParams;
  const format: PrintFormat = f === "80" ? "80" : "a5";
  const user = await requireUser(`/admin/nota/${id}/cetak`);
  const [invoice, business] = await Promise.all([getInvoicePrint(user, id), getSetting(SETTING_KEYS.business, businessProfileSchema)]);
  if (!invoice || invoice.status === "DRAFT") notFound();
  return (
    <div>
      <PrintToolbar basePath={`/admin/nota/${id}/cetak`} format={format} back={{ href: `/admin/nota/${id}`, label: "Kembali ke nota" }} />
      <InvoicePrint invoice={invoice} format={format} business={business} />
    </div>
  );
}
