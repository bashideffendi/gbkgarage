import { ArrowLeftIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Forbidden } from "@/components/admin/forbidden";
import { OpnameCounter, OpnameFlowActions } from "@/components/admin/inventory/opname-counter";
import { StatusChip } from "@/components/ui/status-chip";
import { formatDateTime } from "@/lib/date";
import { can } from "@/lib/rbac";
import { requireUser } from "@/lib/session";
import { getOpname } from "@/modules/inventory/queries";
import { OPNAME_STATUS_LABEL } from "@/modules/inventory/service";

export const metadata: Metadata = { title: "Opname" };

type Props = { params: Promise<{ id: string }> };

export default async function OpnamePage({ params }: Props) {
  const { id } = await params;
  const user = await requireUser(`/admin/stok/opname/${id}`);
  if (!can(user.role, "stock.opname")) return <Forbidden description="Opname dilakukan Pemilik dan Admin." />;
  const o = await getOpname(user, id);
  if (!o) notFound();
  const canApprove = can(user.role, "opname.approve");
  const mismatchedItems = o.items.filter((i) => i.diff !== null && i.diff !== 0);

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div>
        <Link href="/admin/stok?t=opname" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeftIcon className="size-4" aria-hidden /> Opname
        </Link>
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <h1 className="font-mono text-xl font-semibold tracking-tight">{o.code}</h1>
          <StatusChip tone={o.status === "APPROVED" ? "ok" : o.status === "SUBMITTED" ? "attention" : o.status === "OPEN" ? "info" : "neutral"}>{OPNAME_STATUS_LABEL[o.status]}</StatusChip>
        </div>
        <p className="mt-1 text-sm text-muted-foreground">
          Dimulai {formatDateTime(o.startedAt)}
          {o.submittedAt ? ` · diajukan ${formatDateTime(o.submittedAt)}` : ""}
          {o.finishedAt ? ` · selesai ${formatDateTime(o.finishedAt)}` : ""}
        </p>
        {o.status === "OPEN" && !o.showSystem ? <p className="mt-2 text-[13px] text-muted-foreground">Stok sistem sengaja tidak ditampilkan supaya hitungan murni dari rak.</p> : null}
      </div>
      <OpnameFlowActions opnameId={o.id} status={o.status} canApprove={canApprove} mismatched={o.progress.mismatched} />
      {o.status === "SUBMITTED" || o.status === "APPROVED" ? (
        <section aria-labelledby="selisih" className="space-y-2">
          <h2 id="selisih" className="text-base font-semibold">
            Selisih ({mismatchedItems.length})
          </h2>
          {mismatchedItems.length === 0 ? (
            <p className="rounded-md border bg-card px-4 py-6 text-center text-sm text-muted-foreground">Semua hitungan sama dengan sistem.</p>
          ) : (
            <ul className="divide-y overflow-hidden rounded-md border bg-card">
              {mismatchedItems.map((i) => (
                <li key={i.id} className="flex items-center gap-3 px-4 py-2.5 text-sm">
                  <span className="min-w-0 flex-1">{i.product.name}</span>
                  <span className="text-muted-foreground tabular">
                    {i.systemQty} → {i.countedQty}
                  </span>
                  <span className={i.diff! < 0 ? "w-12 text-right font-semibold text-urgent tabular" : "w-12 text-right font-semibold text-attention tabular"}>{i.diff! > 0 ? `+${i.diff}` : i.diff}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}
      <section aria-labelledby="hitung" className="space-y-2">
        <h2 id="hitung" className="text-base font-semibold">
          {o.status === "OPEN" ? "Hitung part" : "Semua part"}
        </h2>
        <OpnameCounter opnameId={o.id} items={o.items} editable={o.status === "OPEN"} />
      </section>
    </div>
  );
}
