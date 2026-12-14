import { ArrowLeftIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Forbidden } from "@/components/admin/forbidden";
import { PayPurchase } from "@/components/admin/inventory/pay-purchase";
import { StatusChip } from "@/components/ui/status-chip";
import { formatDate, formatDateTime } from "@/lib/date";
import { formatRupiah } from "@/lib/money";
import { can } from "@/lib/rbac";
import { requireUser } from "@/lib/session";
import { listCashAccounts } from "@/modules/invoice/queries";
import { getPurchase } from "@/modules/inventory/queries";

export const metadata: Metadata = { title: "Pembelian" };

type Props = { params: Promise<{ id: string }> };

export default async function PurchasePage({ params }: Props) {
  const { id } = await params;
  const user = await requireUser(`/admin/pembelian/${id}`);
  if (!can(user.role, "purchase.manage")) return <Forbidden description="Pembelian stok hanya untuk Pemilik." />;
  const p = await getPurchase(user, id);
  if (!p) notFound();
  const accounts = p.paidAt ? [] : await listCashAccounts(user);

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <Link href="/admin/pembelian" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeftIcon className="size-4" aria-hidden /> Pembelian
        </Link>
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <h1 className="font-mono text-xl font-semibold tracking-tight">{p.code}</h1>
          {p.paidAt ? <StatusChip tone="ok">Lunas</StatusChip> : <StatusChip tone="attention">Belum dibayar</StatusChip>}
        </div>
        <p className="mt-1 text-sm text-muted-foreground">
          {p.supplier.name} · nota {formatDate(p.date)} · dicatat {formatDateTime(p.createdAt)}
          {p.paidAt && p.account ? ` · dibayar dari ${p.account.name}` : ""}
        </p>
        {p.note ? <p className="mt-2 text-sm">{p.note}</p> : null}
      </div>
      {!p.paidAt ? (
        <section aria-labelledby="bayar" className="space-y-2 rounded-md border border-attention/40 bg-attention-subtle/40 p-4">
          <h2 id="bayar" className="text-sm font-semibold">
            Utang ke Supplier {formatRupiah(p.total)}
          </h2>
          <PayPurchase purchaseId={p.id} accounts={accounts} />
        </section>
      ) : null}
      <div className="overflow-hidden rounded-md border bg-card">
        <ul className="divide-y">
          {p.items.map((i) => (
            <li key={i.id} className="flex items-start gap-3 px-4 py-2.5 text-sm">
              <span className="min-w-0 flex-1">
                {i.product.name}
                <span className="block font-mono text-[12px] text-muted-foreground">{i.product.sku}</span>
              </span>
              <span className="text-muted-foreground tabular">
                {i.qty} {i.product.unit} × {formatRupiah(i.unitCost)}
              </span>
              <span className="w-28 text-right font-medium tabular">{formatRupiah(i.qty * i.unitCost)}</span>
            </li>
          ))}
        </ul>
        <div className="flex justify-between border-t px-4 py-3 font-semibold">
          <span>Total</span>
          <span className="tabular">{formatRupiah(p.total)}</span>
        </div>
      </div>
    </div>
  );
}
