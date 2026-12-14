import { ArrowLeftIcon, ExternalLinkIcon, StarIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AnonymizeButton, CustomerEditDialog, RotateCardButton, WaButton } from "@/components/admin/crm/crm-actions";
import { Forbidden } from "@/components/admin/forbidden";
import { PlateChip } from "@/components/ui/plate-chip";
import { StatusChip } from "@/components/ui/status-chip";
import { formatDateShort, formatDateTime } from "@/lib/date";
import { CUSTOMER_SOURCE_LABEL, TRANSMISSION_LABEL } from "@/lib/labels";
import { formatRupiah } from "@/lib/money";
import { formatPhone } from "@/lib/phone";
import { can } from "@/lib/rbac";
import { requireUser } from "@/lib/session";
import { getCustomerProfile } from "@/modules/crm/queries";
import { getSetting } from "@/modules/settings/queries";
import { SETTING_KEYS, generationsSchema } from "@/modules/settings/schema";
import { REMINDER_KIND_LABEL, REVIEW_STATUS_LABEL } from "@/modules/crm/service";
import { INVOICE_STATUS_LABEL } from "@/modules/invoice/service";
import { WA_TEMPLATES, type WaTemplateKey } from "@/modules/notify/templates";
import { WO_STATUS_LABEL, WO_STATUS_TONE } from "@/modules/workorder/service";

export const metadata: Metadata = { title: "Profil pelanggan" };

type Props = { params: Promise<{ id: string }> };

const POINT_REASON = { EARN: "Dapat", REDEEM: "Tukar", ADJUST: "Koreksi", REVERSAL: "Dibatalkan" } as const;

export default async function CustomerProfilePage({ params }: Props) {
  const { id } = await params;
  const user = await requireUser(`/admin/pelanggan/${id}`);
  if (!can(user.role, "customer.read")) return <Forbidden description="Data pelanggan untuk Pemilik dan Admin." />;
  const [c, generations] = await Promise.all([getCustomerProfile(user, id), getSetting(SETTING_KEYS.generations, generationsSchema)]);
  if (!c) notFound();
  const genLabel = (code: string | null) => (code ? (generations?.find((g) => g.code === code)?.label ?? code) : null);
  const canWrite = can(user.role, "customer.write");

  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <Link href="/admin/pelanggan" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeftIcon className="size-3.5" aria-hidden /> Pelanggan
        </Link>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-xl font-semibold tracking-tight">{c.name}</h1>
            <p className="mt-0.5 text-sm text-muted-foreground tabular">
              {formatPhone(c.phone)} · {CUSTOMER_SOURCE_LABEL[c.source]} · sejak {formatDateShort(c.createdAt)}
            </p>
            {c.tags.length || c.waOptOut ? (
              <div className="mt-2 flex flex-wrap gap-1">
                {c.tags.map((t) => (
                  <StatusChip key={t} tone="info">
                    {t}
                  </StatusChip>
                ))}
                {c.waOptOut ? <StatusChip tone="attention">Tidak mau dikirimi WA</StatusChip> : null}
              </div>
            ) : null}
          </div>
          {canWrite ? (
            <div className="flex flex-wrap gap-1.5">
              <WaButton target={{ templateKey: "customer_card", entity: "customer", entityId: c.id }} title="Kirim kartu pelanggan" label="Kirim kartu" />
              <CustomerEditDialog customer={c} />
            </div>
          ) : null}
        </div>
      </div>

      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Kunjungan" value={c.workOrders.filter((w) => w.status !== "CANCELLED").length.toLocaleString("id-ID")} />
        <Stat label="Total dibayar" value={formatRupiah(c.spent)} />
        <Stat label="Poin" value={c.pointBalance.toLocaleString("id-ID")} hint={`senilai ${formatRupiah(c.pointValue)}`} />
        <Stat label="Pengingat antre" value={String(c.reminders.length)} hint={c.reminders[0] ? `${REMINDER_KIND_LABEL[c.reminders[0].kind]} · ${formatDateShort(c.reminders[0].dueDate)}` : undefined} />
      </dl>

      <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
        <div className="min-w-0 space-y-6">
          <Section id="kendaraan" title="Kendaraan">
            <ul className="divide-y rounded-md border bg-card text-sm">
              {c.vehicles.map((v) => (
                <li key={v.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5">
                  <PlateChip plate={v.plate} />
                  <span className="min-w-0 flex-1 text-muted-foreground">
                    {[genLabel(v.generation), v.year, v.transmission ? TRANSMISSION_LABEL[v.transmission] : null, v.color].filter(Boolean).join(" · ")}
                  </span>
                  <span className="text-[12px] text-muted-foreground tabular">
                    {v.lastOdometer ? `${v.lastOdometer.toLocaleString("id-ID")} km` : "—"} · {v.lastServiceAt ? `servis ${formatDateShort(v.lastServiceAt)}` : "belum servis"}
                  </span>
                </li>
              ))}
            </ul>
          </Section>

          {c.pending.length ? (
            <Section id="tertunda" title="Pekerjaan tertunda">
              <ul className="divide-y rounded-md border border-attention/40 bg-attention-subtle/40 text-sm">
                {c.pending.map((p, i) => (
                  <li key={i} className="flex flex-wrap items-center gap-x-3 px-4 py-2">
                    <PlateChip plate={p.plate} />
                    <span className="min-w-0 flex-1">{p.description}</span>
                    <span className="text-[12px] text-muted-foreground tabular">
                      {p.unitPrice ? formatRupiah(p.unitPrice * p.qty) : ""} {p.date ? `· ditolak ${formatDateShort(p.date)}` : ""}
                    </span>
                  </li>
                ))}
              </ul>
            </Section>
          ) : null}

          <Section id="riwayat" title="Riwayat servis">
            {c.workOrders.length === 0 ? (
              <p className="rounded-md border bg-card px-4 py-6 text-center text-sm text-muted-foreground">Belum pernah servis. Riwayat muncul setelah check-in pertama.</p>
            ) : (
              <ul className="divide-y rounded-md border bg-card text-sm">
                {c.workOrders.map((w) => (
                  <li key={w.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5">
                    <Link href={`/admin/wo/${w.id}`} className="font-mono text-[13px] hover:underline">
                      {w.code}
                    </Link>
                    <PlateChip plate={w.vehicle.plate} />
                    <StatusChip tone={WO_STATUS_TONE[w.status]} className="ml-auto">
                      {WO_STATUS_LABEL[w.status]}
                    </StatusChip>
                    <span className="w-full truncate text-muted-foreground">{w.complaint}</span>
                    <span className="w-full text-[12px] text-muted-foreground tabular">
                      {formatDateShort(w.createdAt)} · {w.odometerIn.toLocaleString("id-ID")} km
                      {w.invoices.map((i) => (
                        <span key={i.id}>
                          {" · "}
                          <Link href={`/admin/nota/${i.id}`} className="hover:underline">
                            {i.code} {formatRupiah(i.total)} ({INVOICE_STATUS_LABEL[i.status]})
                          </Link>
                        </span>
                      ))}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Section>
        </div>

        <aside className="space-y-6">
          <Section id="kontak" title="Kontak & catatan">
            <dl className="space-y-2 rounded-md border bg-card p-4 text-sm">
              <Row label="Email" value={c.email} />
              <Row label="Alamat" value={c.address} />
              <Row label="Catatan" value={c.notes} />
            </dl>
          </Section>
          <Section id="kartu" title="Kartu pelanggan">
            <div className="space-y-2 rounded-md border bg-card p-4 text-sm">
              <a href={`/k/${c.cardToken}`} target="_blank" rel="noopener" className="inline-flex items-center gap-1 text-primary hover:underline">
                Buka kartu <ExternalLinkIcon className="size-3.5" aria-hidden />
              </a>
              <p className="text-[12px] text-muted-foreground">Riwayat servis, poin, dan QR pelanggan. Link khusus pelanggan ini.</p>
              {canWrite ? (
                <div className="-ml-2 flex flex-wrap">
                  <RotateCardButton customerId={c.id} />
                  {can(user.role, "customer.anonymize") ? <AnonymizeButton customerId={c.id} /> : null}
                </div>
              ) : null}
            </div>
          </Section>
          <Section id="poin" title="Poin">
            {c.points.length === 0 ? (
              <p className="rounded-md border bg-card px-4 py-4 text-sm text-muted-foreground">Belum ada poin. Poin didapat saat nota lunas.</p>
            ) : (
              <ul className="divide-y rounded-md border bg-card text-sm">
                {c.points.map((p) => (
                  <li key={p.id} className="flex justify-between gap-2 px-4 py-2">
                    <span>
                      {POINT_REASON[p.reason]}
                      <span className="block text-[12px] text-muted-foreground">{formatDateShort(p.at)}</span>
                    </span>
                    <span className={p.delta > 0 ? "text-ok tabular" : "tabular"}>
                      {p.delta > 0 ? "+" : ""}
                      {p.delta.toLocaleString("id-ID")}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Section>
          <Section id="wa" title="Pesan WA terkirim">
            {c.waLogs.length === 0 ? (
              <p className="rounded-md border bg-card px-4 py-4 text-sm text-muted-foreground">Belum ada pesan yang dicatat.</p>
            ) : (
              <ul className="divide-y rounded-md border bg-card text-sm">
                {c.waLogs.map((l) => (
                  <li key={l.id} className="px-4 py-2">
                    {WA_TEMPLATES[l.templateKey as WaTemplateKey]?.label ?? l.templateKey}
                    <span className="block text-[12px] text-muted-foreground tabular">{formatDateTime(l.at)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Section>
          {c.reviews.length ? (
            <Section id="ulasan" title="Ulasan">
              <ul className="divide-y rounded-md border bg-card text-sm">
                {c.reviews.map((r) => (
                  <li key={r.id} className="px-4 py-2">
                    <span className="inline-flex items-center gap-1 tabular">
                      <StarIcon className="size-3.5 fill-current text-attention" aria-hidden /> {r.rating}
                    </span>{" "}
                    <span className="text-[12px] text-muted-foreground">· {REVIEW_STATUS_LABEL[r.status]}</span>
                    {r.comment ? <p className="mt-0.5 text-muted-foreground">{r.comment}</p> : null}
                  </li>
                ))}
              </ul>
            </Section>
          ) : null}
        </aside>
      </div>
    </div>
  );
}

function Section({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section aria-labelledby={id} className="space-y-2">
      <h2 id={id} className="text-base font-semibold">
        {title}
      </h2>
      {children}
    </section>
  );
}

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-md border bg-card p-3">
      <dt className="text-[12px] text-muted-foreground">{label}</dt>
      <dd className="mt-1 text-lg font-semibold tabular">{value}</dd>
      {hint ? <dd className="text-[12px] text-muted-foreground">{hint}</dd> : null}
    </div>
  );
}

function Row({ label, value }: { label: string; value: string | null }) {
  return (
    <div>
      <dt className="text-[12px] text-muted-foreground">{label}</dt>
      <dd className="break-words whitespace-pre-line">{value || "—"}</dd>
    </div>
  );
}
