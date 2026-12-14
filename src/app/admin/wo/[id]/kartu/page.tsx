import type { Metadata } from "next";
import { notFound } from "next/navigation";
import QRCode from "qrcode";
import { PrintButton } from "@/components/admin/wo/print-button";
import { formatDateTime } from "@/lib/date";
import { formatPlate } from "@/lib/plate";
import { requireUser } from "@/lib/session";
import { siteConfig } from "@/config/site";
import { getWoDetail } from "@/modules/workorder/queries";

export const metadata: Metadata = { title: "Kartu WO" };

type Props = { params: Promise<{ id: string }> };

/** Kartu QR yang ditaruh di dasbor mobil. Scan dari Mode mekanik membuka WO ini (SPEC 7.4). */
export default async function WoCardPage({ params }: Props) {
  const { id } = await params;
  const user = await requireUser(`/admin/wo/${id}/kartu`);
  const wo = await getWoDetail(user, id).catch(() => null);
  if (!wo) notFound();
  // Isi QR cukup kode WO: aman bila kartu tertinggal di mobil, karena membukanya tetap butuh login.
  const svg = await QRCode.toString(`GBK:${wo.code}`, { type: "svg", margin: 0, errorCorrectionLevel: "M" });

  return (
    <div className="space-y-4">
      <div className="flex justify-end print:hidden">
        <PrintButton />
      </div>
      {/* Ukuran kartu nama 85 × 55 mm (SPEC 7.5). */}
      <article className="mx-auto flex h-[55mm] w-[85mm] gap-3 overflow-hidden rounded-[3mm] border-2 border-black bg-white p-[4mm] text-black">
        <div className="flex w-[30mm] shrink-0 flex-col items-center justify-between">
          <div className="w-[28mm]" dangerouslySetInnerHTML={{ __html: svg }} />
          <span className="font-mono text-[11px] font-bold">{wo.code}</span>
        </div>
        <div className="flex min-w-0 flex-1 flex-col">
          <span className="text-[10px] font-semibold tracking-wide uppercase">{siteConfig.name}</span>
          <span className="mt-1 font-mono text-lg leading-tight font-bold tracking-wider">{formatPlate(wo.vehicle.plate)}</span>
          <span className="truncate text-[11px]">{wo.customer.name}</span>
          <p className="mt-1 line-clamp-3 text-[10px] leading-snug">{wo.complaint}</p>
          <span className="mt-auto text-[9px]">
            {formatDateTime(wo.createdAt)} · {wo.odometerIn.toLocaleString("id-ID")} km
          </span>
        </div>
      </article>
    </div>
  );
}
