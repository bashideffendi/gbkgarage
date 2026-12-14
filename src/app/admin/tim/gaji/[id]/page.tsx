import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Forbidden } from "@/components/admin/forbidden";
import { PrintButton } from "@/components/admin/wo/print-button";
import { formatDateShort, wibDateKey } from "@/lib/date";
import { formatRupiah } from "@/lib/money";
import { can } from "@/lib/rbac";
import { requireUser } from "@/lib/session";
import { addDays, monthLabel } from "@/modules/finance/service";
import { getPayroll } from "@/modules/hr/queries";
import { bpsToPercent } from "@/modules/hr/service";
import { getSetting } from "@/modules/settings/queries";
import { SETTING_KEYS, businessProfileSchema } from "@/modules/settings/schema";

export const metadata: Metadata = { title: "Slip gaji" };

type Props = { params: Promise<{ id: string }> };

/** Slip gaji A5, dicetak lewat print CSS + "Simpan sebagai PDF" (tanpa Puppeteer). */
export default async function PayslipPage({ params }: Props) {
  const { id } = await params;
  const user = await requireUser(`/admin/tim/gaji/${id}`);
  if (!can(user.role, "hr.payroll")) return <Forbidden description="Slip gaji hanya untuk Pemilik." />;
  const [p, business] = await Promise.all([getPayroll(user, id), getSetting(SETTING_KEYS.business, businessProfileSchema)]);
  if (!p) notFound();
  const month = wibDateKey(p.periodStart);
  const rows: Array<[string, number, string?]> = [
    ["Gaji pokok", p.base, `${p.presentDays} dari ${p.workDays} hari kerja · pokok penuh ${formatRupiah(p.employee.baseSalary)}`],
    ["Komisi jasa", p.commission, `${bpsToPercent(p.employee.commissionBps)} dari jasa yang dikerjakan (nota lunas)`],
    ["Bonus", p.bonus, p.note ?? undefined],
  ];

  return (
    <div>
      <style>{`@media print { @page { size: A5 portrait; margin: 10mm; } }`}</style>
      <div className="mx-auto mb-4 flex max-w-[148mm] items-center justify-between gap-2 print:hidden">
        <Link href={`/admin/tim?t=gaji&bulan=${month.slice(0, 7)}`} className="text-sm text-muted-foreground hover:text-foreground">
          ← Kembali ke gaji
        </Link>
        <PrintButton label="Cetak / PDF" />
      </div>
      <article className="mx-auto max-w-[148mm] space-y-5 rounded-md border bg-white p-6 text-[13px] text-black print:max-w-none print:rounded-none print:border-0 print:p-0">
        <header className="flex items-start justify-between gap-4 border-b border-black/20 pb-3">
          <div>
            <p className="text-base font-semibold">{business?.fullName ?? "GBK Garage"}</p>
            <p className="text-[11px] text-black/60">{business ? `${business.address}, ${business.city}` : ""}</p>
          </div>
          <div className="text-right">
            <p className="font-semibold">SLIP GAJI</p>
            <p className="font-mono text-[11px]">{p.code}</p>
          </div>
        </header>
        <dl className="grid grid-cols-2 gap-y-1">
          <dt className="text-black/60">Nama</dt>
          <dd className="font-medium">{p.employee.name}</dd>
          <dt className="text-black/60">Jabatan</dt>
          <dd>{p.employee.position}</dd>
          <dt className="text-black/60">Periode</dt>
          <dd>
            {monthLabel(month)} ({formatDateShort(p.periodStart)} – {formatDateShort(new Date(`${addDays(wibDateKey(p.periodEnd), -1)}T05:00:00Z`))})
          </dd>
        </dl>
        <table className="w-full">
          <tbody className="align-top">
            {rows.map(([label, amount, hint]) => (
              <tr key={label} className="border-b border-black/10">
                <td className="py-2">
                  {label}
                  {hint ? <span className="block text-[11px] text-black/60">{hint}</span> : null}
                </td>
                <td className="py-2 text-right tabular">{formatRupiah(amount)}</td>
              </tr>
            ))}
            {p.advances.map((a, i) => (
              <tr key={i} className="border-b border-black/10">
                <td className="py-2">
                  Potongan kasbon {formatDateShort(a.date)}
                  {a.note ? <span className="block text-[11px] text-black/60">{a.note}</span> : null}
                </td>
                <td className="py-2 text-right tabular">−{formatRupiah(a.amount)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <td className="pt-3 text-base font-semibold">Diterima</td>
              <td className="pt-3 text-right text-base font-semibold tabular">{formatRupiah(p.total)}</td>
            </tr>
          </tfoot>
        </table>
        <p className="text-[11px] text-black/60">{p.paidAt ? `Dibayar ${formatDateShort(p.paidAt)}.` : "Belum dibayar (draf)."}</p>
        <div className="grid grid-cols-2 gap-8 pt-6 text-center text-[11px]">
          <div>
            <p>Penerima</p>
            <p className="mt-12 border-t border-black/40 pt-1">{p.employee.name}</p>
          </div>
          <div>
            <p>Pemilik</p>
            <p className="mt-12 border-t border-black/40 pt-1">&nbsp;</p>
          </div>
        </div>
      </article>
    </div>
  );
}
