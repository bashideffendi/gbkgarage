import { MegaphoneIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { NewCampaignDialog } from "@/components/admin/crm/crm-actions";
import { Forbidden } from "@/components/admin/forbidden";
import { PageHeader } from "@/components/admin/page-header";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { formatDateShort } from "@/lib/date";
import { can } from "@/lib/rbac";
import { requireUser } from "@/lib/session";
import { listCampaigns, segmentCustomerIds } from "@/modules/crm/queries";
import { SEGMENTS } from "@/modules/crm/service";
import { WA_TEMPLATES, type WaTemplateKey } from "@/modules/notify/templates";

export const metadata: Metadata = { title: "Kampanye WA" };

export default async function CampaignsPage() {
  const user = await requireUser("/admin/kampanye");
  if (!can(user.role, "wa.send")) return <Forbidden description="Kampanye untuk Pemilik dan Admin." />;
  const [rows, ...segIds] = await Promise.all([listCampaigns(user), ...SEGMENTS.map((s) => segmentCustomerIds(s.key))]);
  const counts = Object.fromEntries(SEGMENTS.map((s, i) => [s.key, segIds[i]?.length ?? 0]));

  return (
    <div className="space-y-5">
      <PageHeader title="Kampanye WA" description="Kirim pesan ke satu segmen pelanggan, satu per satu lewat WhatsApp." action={<NewCampaignDialog counts={counts} />} />
      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {SEGMENTS.map((s) => (
          <Link key={s.key} href={`/admin/pelanggan?segmen=${s.key}`} className="rounded-md border bg-card p-3 hover:bg-muted/50">
            <dt className="text-[12px] text-muted-foreground">{s.label}</dt>
            <dd className="mt-1 text-lg font-semibold tabular">{(counts[s.key] ?? 0).toLocaleString("id-ID")}</dd>
          </Link>
        ))}
      </dl>
      {rows.length === 0 ? (
        <Empty className="border bg-card">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <MegaphoneIcon />
            </EmptyMedia>
            <EmptyTitle>Belum ada kampanye</EmptyTitle>
            <EmptyDescription>Mulai dari segmen &quot;Tidak datang &gt; 6 bulan&quot; untuk mengajak pelanggan kembali servis.</EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <ul className="divide-y rounded-md border bg-card text-sm">
          {rows.map((c) => {
            const total = c.queued + c.sent + c.skipped;
            const pct = total ? Math.round(((c.sent + c.skipped) / total) * 100) : 0;
            return (
              <li key={c.id}>
                <Link href={`/admin/kampanye/${c.id}`} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 hover:bg-muted/50">
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium">{c.name}</span>
                    <span className="block text-[12px] text-muted-foreground">
                      {WA_TEMPLATES[c.templateKey as WaTemplateKey]?.label ?? c.templateKey} · {formatDateShort(c.createdAt)}
                    </span>
                  </span>
                  <span className="w-full sm:w-48">
                    <span className="flex justify-between text-[12px] text-muted-foreground tabular">
                      <span>
                        {c.sent} terkirim · {c.queued} antre
                      </span>
                      <span>{pct}%</span>
                    </span>
                    <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden>
                      <span className="block h-full bg-primary" style={{ width: `${pct}%` }} />
                    </span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
