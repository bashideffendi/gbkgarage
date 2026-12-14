import { ArrowLeftIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { EstimatePanel, type EstimateView } from "@/components/admin/wo/estimate-panel";
import { InspectionStepper } from "@/components/admin/wo/inspection-stepper";
import { PickPartButton } from "@/components/admin/wo/mechanic-scan";
import { NoteForm, WoPoll, WoStatusActions } from "@/components/admin/wo/wo-detail-actions";
import { PlateChip } from "@/components/ui/plate-chip";
import { StatusChip } from "@/components/ui/status-chip";
import { UserFacingError } from "@/lib/errors";
import { can } from "@/lib/rbac";
import { requireUser } from "@/lib/session";
import { getWoDetail } from "@/modules/workorder/queries";
import { WO_STATUS_LABEL, WO_STATUS_TONE } from "@/modules/workorder/service";

export const metadata: Metadata = { title: "WO · Mode mekanik" };

type Props = { params: Promise<{ id: string }> };

export default async function MechanicWoPage({ params }: Props) {
  const { id } = await params;
  const user = await requireUser(`/admin/mekanik/wo/${id}`);
  const wo = await getWoDetail(user, id).catch((e) => {
    if (e instanceof UserFacingError) return null;
    throw e;
  });
  if (!wo) notFound();

  const assigned = wo.mechanics.some((m) => m.id === user.id);
  const canWork = assigned || can(user.role, "wo.manage");
  const closed = wo.status === "DONE" || wo.status === "CANCELLED";
  const approved = wo.estimates.flatMap((e) => e.items.filter((i) => i.decision === "APPROVED"));
  const working = wo.status === "IN_PROGRESS" || wo.status === "WAITING_PARTS";
  const estimates: EstimateView[] = wo.estimates.map((e) => ({
    id: e.id,
    round: e.round,
    status: e.status,
    sentAt: e.sentAt?.toISOString() ?? null,
    respondedAt: e.respondedAt?.toISOString() ?? null,
    respondedVia: e.respondedVia,
    responderName: e.responderName,
    items: e.items.map((i) => ({ id: i.id, kind: i.kind, description: i.description, qty: i.qty, unitPrice: null, priority: i.priority, decision: i.decision, proposedById: i.proposedById })),
    totals: null,
  }));

  return (
    <div className="mx-auto max-w-md space-y-5">
      <WoPoll workOrderId={wo.id} />
      <Link href="/admin/mekanik" className="inline-flex min-h-11 items-center gap-1 text-sm text-muted-foreground">
        <ArrowLeftIcon className="size-4" aria-hidden /> Tugas saya
      </Link>
      <header className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <PlateChip plate={wo.vehicle.plate} className="text-sm" />
          <StatusChip tone={WO_STATUS_TONE[wo.status]}>{WO_STATUS_LABEL[wo.status]}</StatusChip>
          <span className="font-mono text-[13px] text-muted-foreground">{wo.code}</span>
        </div>
        <p className="text-sm whitespace-pre-line">{wo.complaint}</p>
      </header>

      {canWork && !closed ? <WoStatusActions workOrderId={wo.id} code={wo.code} status={wo.status} role={user.role} assigned={assigned} large /> : null}

      {approved.length > 0 ? (
        <section aria-labelledby="kerjakan" className="space-y-2">
          <h2 id="kerjakan" className="text-base font-semibold">
            Disetujui pelanggan
          </h2>
          <ul className="divide-y rounded-md border bg-card text-sm">
            {approved.map((i) => (
              <li key={i.id} className="flex min-h-11 items-center gap-2 px-4 py-2">
                <span className="text-[11px] font-medium text-muted-foreground uppercase">{i.kind === "PART" ? "Part" : "Jasa"}</span>
                <span className="min-w-0 flex-1">{i.description}</span>
                <span className="tabular">{i.qty}×</span>
              </li>
            ))}
          </ul>
          {working && canWork ? <PickPartButton workOrderId={wo.id} /> : null}
        </section>
      ) : null}

      {wo.inspection ? (
        <section aria-labelledby="inspeksi" className="space-y-2">
          <h2 id="inspeksi" className="text-base font-semibold">
            Inspeksi
          </h2>
          <InspectionStepper
            workOrderId={wo.id}
            items={wo.inspection.items.map((i) => ({ id: i.id, group: i.group, label: i.label, status: i.status, note: i.note, measurement: i.measurement, photos: i.photos }))}
            completed={!!wo.inspection.completedAt}
            readOnly={closed || !canWork}
          />
        </section>
      ) : null}

      <section aria-labelledby="usulan" className="space-y-2">
        <h2 id="usulan" className="text-base font-semibold">
          Usulan pekerjaan
        </h2>
        <EstimatePanel workOrderId={wo.id} estimates={estimates} picks={[]} canPrice={false} canPropose={canWork} userId={user.id} closed={closed} />
      </section>

      {!closed && canWork ? (
        <section aria-labelledby="catatan" className="space-y-2">
          <h2 id="catatan" className="text-base font-semibold">
            Catatan
          </h2>
          <NoteForm workOrderId={wo.id} canPublic={false} />
        </section>
      ) : null}
    </div>
  );
}
