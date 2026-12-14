import { ArrowLeftIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { RecipientActions } from "@/components/admin/crm/crm-actions";
import { Forbidden } from "@/components/admin/forbidden";
import { PlateChip } from "@/components/ui/plate-chip";
import { StatusChip } from "@/components/ui/status-chip";
import { formatDateShort, formatDateTime } from "@/lib/date";
import { can } from "@/lib/rbac";
import { requireUser } from "@/lib/session";
import { getCampaign } from "@/modules/crm/queries";
import { SEGMENTS } from "@/modules/crm/service";
import { WA_TEMPLATES, type WaTemplateKey } from "@/modules/notify/templates";

export const metadata: Metadata = { title: "Kampanye" };

type Props = { params: Promise<{ id: string }> };
const STATUS = { QUEUED: "Antre", SENT: "Terkirim", SKIPPED: "Dilewati" } as const;

export default async function CampaignPage({ params }: Props) {
  const { id } = await params;
  const user = await requireUser(`/admin/kampanye/${id}`);
  if (!can(user.role, "wa.send")) return <Forbidden description="Kampanye untuk Pemilik dan Admin." />;
  const c = await getCampaign(user, id);
  if (!c) notFound();
  const sent = c.recipients.filter((r) => r.status === "SENT").length;
  const done = c.recipients.filter((r) => r.status !== "QUEUED").length;
  const pct = c.recipients.length ? Math.round((done / c.recipients.length) * 100) : 0;
  const segment = (c.filter as { segment?: string } | null)?.segment;

  return (
    <div className="space-y-5">
      <div className="space-y-3">
        <Link href="/admin/kampanye" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeftIcon className="size-3.5" aria-hidden /> Kampanye
        </Link>
        <div>
          <h1 className="text-xl font-semibold tracking-tight">{c.name}</h1>
          <p className="mt-0.5 text-sm text-muted-foreground">
            {SEGMENTS.find((s) => s.key === segment)?.label ?? "Segmen"} · {WA_TEMPLATES[c.templateKey as WaTemplateKey]?.label ?? c.templateKey} · dibuat {formatDateShort(c.createdAt)}
          </p>
        </div>
      </div>
      <div className="rounded-md border bg-card p-4">
        <div className="flex justify-between text-sm tabular">
          <span>
            {sent} terkirim dari {c.recipients.length} penerima
          </span>
          <span className="text-muted-foreground">{pct}% selesai</span>
        </div>
        <div className="mt-2 h-2 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Progres kampanye">
          <div className="h-full bg-primary transition-[width]" style={{ width: `${pct}%` }} />
        </div>
        <p className="mt-2 text-[12px] text-muted-foreground">Tekan Kirim WA, kirim pesannya di WhatsApp, lalu kembali ke sini. Status tersimpan otomatis.</p>
      </div>
      {c.recipients.length === 0 ? (
        <p className="rounded-md border bg-card px-4 py-6 text-center text-sm text-muted-foreground">Tidak ada penerima. Segmen kosong saat kampanye dibuat.</p>
      ) : (
        <ul className="divide-y rounded-md border bg-card text-sm">
          {c.recipients.map((r) => (
            <li key={r.customer.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-2.5">
              <span className="min-w-0 flex-1">
                <Link href={`/admin/pelanggan/${r.customer.id}`} className="font-medium hover:underline">
                  {r.customer.name}
                </Link>
                <span className="ml-2 inline-flex gap-1 align-middle">
                  {r.customer.vehicles.map((v) => (
                    <PlateChip key={v.plate} plate={v.plate} />
                  ))}
                </span>
                {r.sentAt ? <span className="block text-[12px] text-muted-foreground tabular">dikirim {formatDateTime(r.sentAt)}</span> : null}
              </span>
              {r.status !== "QUEUED" ? <StatusChip tone={r.status === "SENT" ? "ok" : "neutral"}>{STATUS[r.status]}</StatusChip> : null}
              {r.customer.waOptOut && r.status === "QUEUED" ? (
                <StatusChip tone="neutral">Tidak mau WA</StatusChip>
              ) : (
                <RecipientActions campaignId={c.id} customerId={r.customer.id} name={r.customer.name} templateKey={c.templateKey} status={r.status} />
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
