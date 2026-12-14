import { ArrowLeftIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { EstimatePanel, type EstimateView } from "@/components/admin/wo/estimate-panel";
import { CreateInvoiceButton, FinishWoButtons } from "@/components/admin/invoice/invoice-editor";
import { InspectionPanel } from "@/components/admin/wo/inspection-panel";
import { MechanicEditor, NoteForm, PromisedEditor, WoPoll, WoShareActions, WoStatusActions } from "@/components/admin/wo/wo-detail-actions";
import { PlateChip } from "@/components/ui/plate-chip";
import { StatusChip } from "@/components/ui/status-chip";
import { formatDateTime, wibDateTimeInput } from "@/lib/date";
import { formatPhone } from "@/lib/phone";
import { can } from "@/lib/rbac";
import { requireUser } from "@/lib/session";
import { shortGenerationLabel } from "@/modules/catalog/compat";
import { listCatalogPicks } from "@/modules/catalog/queries";
import type { WaTemplateKey } from "@/modules/notify/templates";
import { getSetting } from "@/modules/settings/queries";
import { SETTING_KEYS, generationsSchema } from "@/modules/settings/schema";
import { getWoInvoice } from "@/modules/invoice/queries";
import { INVOICE_STATUS_LABEL, INVOICE_STATUS_TONE, remaining } from "@/modules/invoice/service";
import { formatRupiah } from "@/lib/money";
import { getWoDetail, listMechanics } from "@/modules/workorder/queries";
import { WO_STATUS_LABEL, WO_STATUS_TONE, sinceLabel } from "@/modules/workorder/service";
import { UserFacingError } from "@/lib/errors";

type Props = { params: Promise<{ id: string }> };

export const metadata: Metadata = { title: "Work order" };

export default async function WoDetailPage({ params }: Props) {
  const { id } = await params;
  const user = await requireUser(`/admin/wo/${id}`);
  let wo;
  try {
    wo = await getWoDetail(user, id);
  } catch (e) {
    if (e instanceof UserFacingError) notFound();
    throw e;
  }
  if (!wo) notFound();

  const canManage = can(user.role, "wo.manage");
  const assigned = wo.mechanics.some((m) => m.id === user.id);
  const closed = wo.status === "DONE" || wo.status === "CANCELLED";
  const [picks, mechanics, generations, invoice] = await Promise.all([
    closed ? Promise.resolve([]) : listCatalogPicks(user),
    canManage ? listMechanics() : Promise.resolve([]),
    getSetting(SETTING_KEYS.generations, generationsSchema),
    getWoInvoice(user, id),
  ]);
  const canInvoice = can(user.role, "invoice.write");
  const waKeys: WaTemplateKey[] = [];
  if (canManage && !closed) {
    waKeys.push("vehicle_received");
    if (wo.estimates.some((e) => e.status === "SENT")) waKeys.push("estimate_ready");
    if (wo.status === "READY") waKeys.push("ready_for_pickup");
  }
  if (canManage && invoice) {
    if (invoice.paidTotal > 0) waKeys.push("payment_received");
    if (invoice.hasRejected) waKeys.push("payment_rejected");
  }
  const showBilling = canInvoice && (wo.status === "QC" || wo.status === "READY" || !!invoice);
  const genLabel = (generations ?? []).find((g) => g.code === wo.vehicle.generation)?.label;
  const now = new Date();


  const estimates: EstimateView[] = wo.estimates.map((e) => ({
    id: e.id,
    round: e.round,
    status: e.status,
    sentAt: e.sentAt?.toISOString() ?? null,
    respondedAt: e.respondedAt?.toISOString() ?? null,
    respondedVia: e.respondedVia,
    responderName: e.responderName,
    items: e.items.map((i) => ({ id: i.id, kind: i.kind, description: i.description, qty: i.qty, unitPrice: i.unitPrice, priority: i.priority, decision: i.decision, proposedById: i.proposedById })),
    totals: e.totals ? { total: e.totals.total, approved: e.totals.approved } : null,
  }));

  return (
    <div className="space-y-6">
      <WoPoll workOrderId={wo.id} />
      <div>
        <Link href="/admin/bengkel" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeftIcon className="size-4" aria-hidden /> Papan bengkel
        </Link>
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2">
          <h1 className="font-mono text-xl font-semibold tracking-tight">{wo.code}</h1>
          <PlateChip plate={wo.vehicle.plate} />
          <StatusChip tone={WO_STATUS_TONE[wo.status]}>{WO_STATUS_LABEL[wo.status]}</StatusChip>
          <span className="text-[13px] text-muted-foreground">sejak {sinceLabel(wo.statusAt, now)}</span>
        </div>
        <p className="mt-1 text-sm text-muted-foreground">
          {wo.customer.name}
          {genLabel ? ` · ${shortGenerationLabel(genLabel)}` : ""}
          {wo.vehicle.year ? ` ${wo.vehicle.year}` : ""}
        </p>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <WoStatusActions workOrderId={wo.id} code={wo.code} status={wo.status} role={user.role} assigned={assigned} />
        {canManage ? <WoShareActions workOrderId={wo.id} token={wo.token} waKeys={waKeys} /> : null}
      </div>

      {showBilling ? (
        <section aria-labelledby="tagihan" className="flex flex-wrap items-center gap-3 rounded-md border bg-card px-4 py-3">
          <h2 id="tagihan" className="text-sm font-semibold">
            Tagihan
          </h2>
          {invoice ? (
            <>
              <Link href={`/admin/nota/${invoice.id}`} className="font-mono text-sm font-medium hover:underline">
                {invoice.code}
              </Link>
              <StatusChip tone={INVOICE_STATUS_TONE[invoice.status]}>{INVOICE_STATUS_LABEL[invoice.status]}</StatusChip>
              <span className="text-sm tabular">
                {formatRupiah(invoice.total)}
                {invoice.status === "UNPAID" || invoice.status === "PARTIAL" ? <span className="text-muted-foreground"> · sisa {formatRupiah(remaining(invoice.total, invoice.paidTotal))}</span> : null}
              </span>
              <div className="ml-auto">
                {wo.status === "READY" ? (
                  <FinishWoButtons workOrderId={wo.id} paid={invoice.status === "PAID"} canUnpaid={can(user.role, "payment.write") && (invoice.status === "UNPAID" || invoice.status === "PARTIAL")} />
                ) : null}
              </div>
            </>
          ) : (
            <>
              <span className="text-sm text-muted-foreground">Belum ada nota. Item yang disetujui pelanggan otomatis masuk.</span>
              <div className="ml-auto">
                <CreateInvoiceButton workOrderId={wo.id} />
              </div>
            </>
          )}
        </section>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="flex min-w-0 flex-col gap-6">
          <section aria-labelledby="keluhan">
            <h2 id="keluhan" className="mb-2 text-base font-semibold">
              Keluhan
            </h2>
            <p className="rounded-md border bg-card px-4 py-3 text-sm whitespace-pre-line">{wo.complaint}</p>
          </section>

          <section aria-labelledby="inspeksi" className="order-2">
            <div className="mb-2 flex items-center justify-between">
              <h2 id="inspeksi" className="text-base font-semibold">
                Inspeksi
              </h2>
              {wo.inspection ? (
                <span className="text-[13px] text-muted-foreground">
                  {wo.inspection.summary.urgent} segera · {wo.inspection.summary.attention} perhatian · {wo.inspection.summary.ok} baik
                </span>
              ) : null}
            </div>
            {wo.inspection ? (
              <InspectionPanel
                workOrderId={wo.id}
                items={wo.inspection.items.map((i) => ({ id: i.id, group: i.group, label: i.label, status: i.status, note: i.note, measurement: i.measurement, photos: i.photos }))}
                completed={!!wo.inspection.completedAt}
                readOnly={closed || (!canManage && !assigned)}
              />
            ) : (
              <p className="rounded-md border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">
                Daftar inspeksi muncul saat status dipindah ke <strong>Diperiksa</strong>.
              </p>
            )}
          </section>

          <section aria-labelledby="estimasi" className={estimates.length > 0 ? "order-1" : "order-3"}>
            <h2 id="estimasi" className="mb-2 text-base font-semibold">
              Estimasi
            </h2>
            <EstimatePanel
              workOrderId={wo.id}
              estimates={estimates}
              picks={picks}
              canPrice={can(user.role, "estimate.price")}
              canPropose={can(user.role, "estimate.propose") && (canManage || assigned)}
              userId={user.id}
              closed={closed}
            />
          </section>
        </div>

        <aside className="space-y-6">
          <section aria-label="Info WO" className="rounded-md border bg-card text-sm">
            <dl className="divide-y">
              <Row label="Pelanggan">
                {can(user.role, "customer.read") ? (
                  <Link href={`/admin/pelanggan/${wo.customer.id}`} className="hover:underline">
                    {wo.customer.name}
                  </Link>
                ) : (
                  wo.customer.name
                )}
                {wo.customer.phone ? <span className="block text-muted-foreground tabular">{formatPhone(wo.customer.phone)}</span> : null}
              </Row>
              <Row label="Odometer">
                <span className="tabular">{wo.odometerIn.toLocaleString("id-ID")} km</span>
              </Row>
              <Row label="Masuk">{formatDateTime(wo.createdAt)}</Row>
              {wo.booking ? <Row label="Booking">{wo.booking.code}</Row> : null}
              <Row label="Janji selesai">
                {canManage && !closed ? (
                  <PromisedEditor workOrderId={wo.id} value={wo.promisedAt ? wibDateTimeInput(wo.promisedAt) : ""} />
                ) : wo.promisedAt ? (
                  formatDateTime(wo.promisedAt)
                ) : (
                  "–"
                )}
              </Row>
              <Row label="Mekanik">
                <div className="flex items-center justify-between gap-2">
                  <span>{wo.mechanics.length > 0 ? wo.mechanics.map((m) => m.name).join(", ") : "Belum ditugaskan"}</span>
                  {canManage && !closed ? <MechanicEditor workOrderId={wo.id} assigned={wo.mechanics} mechanics={mechanics} /> : null}
                </div>
              </Row>
            </dl>
          </section>

          {wo.reservations.length > 0 ? (
            <section aria-labelledby="part">
              <h2 id="part" className="mb-2 text-base font-semibold">
                Part dipesan
              </h2>
              <ul className="divide-y rounded-md border bg-card text-sm">
                {wo.reservations.map((r) => (
                  <li key={r.id} className="flex items-center gap-2 px-4 py-2">
                    <span className="min-w-0 flex-1">
                      {r.product.name}
                      <span className="block font-mono text-[12px] text-muted-foreground">{r.product.sku}</span>
                    </span>
                    <span className="tabular">{r.qty}×</span>
                    <StatusChip tone={r.status === "COMMITTED" ? "ok" : "info"}>{r.status === "COMMITTED" ? "Terpakai" : "Dipesan"}</StatusChip>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          <section aria-labelledby="riwayat">
            <h2 id="riwayat" className="mb-2 text-base font-semibold">
              Riwayat & catatan
            </h2>
            {!closed ? <NoteForm workOrderId={wo.id} canPublic={canManage} /> : null}
            <ol className="mt-3 space-y-3 border-l pl-4">
              {wo.events.map((e) => (
                <li key={e.id} className="relative text-sm">
                  <span className="absolute top-1.5 -left-[21px] size-2 rounded-full bg-border" aria-hidden />
                  <p>
                    {e.type === "STATUS" && e.toStatus ? <strong>{WO_STATUS_LABEL[e.toStatus]}</strong> : null}
                    {e.type === "STATUS" && e.note ? " · " : null}
                    {e.note}
                  </p>
                  <p className="text-[12px] text-muted-foreground">
                    {formatDateTime(e.at)}
                    {e.actorName ? ` · ${e.actorName}` : ""}
                    {e.isPublic ? " · terlihat pelanggan" : ""}
                  </p>
                </li>
              ))}
            </ol>
          </section>
        </aside>
      </div>
    </div>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[100px_minmax(0,1fr)] items-start gap-2 px-4 py-2.5 max-[400px]:grid-cols-1 max-[400px]:gap-0.5">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0">{children}</dd>
    </div>
  );
}
