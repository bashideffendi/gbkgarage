import type { Metadata } from "next";
import { ScrollTextIcon } from "lucide-react";
import Link from "next/link";
import { Forbidden } from "@/components/admin/forbidden";
import { PageHeader } from "@/components/admin/page-header";
import { Button } from "@/components/ui/button";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { formatDateShort, formatTime } from "@/lib/date";
import { can } from "@/lib/rbac";
import { requireUser } from "@/lib/session";
import { auditFacets, listAuditLogs } from "@/modules/settings/queries";

export const metadata: Metadata = { title: "Audit log" };

type Props = { searchParams: Promise<{ entitas?: string; oleh?: string; q?: string; sebelum?: string }> };

/** Label Bahasa Indonesia untuk entitas yang sering muncul; sisanya tampil apa adanya. */
const ENTITY_LABEL: Record<string, string> = {
  auth: "Login",
  booking: "Booking",
  workorder: "Work order",
  estimate: "Estimasi",
  invoice: "Nota",
  payment: "Pembayaran",
  order: "Pesanan",
  product: "Produk",
  service: "Jasa",
  stock: "Stok",
  purchase: "Pembelian",
  expense: "Pengeluaran",
  cash_account: "Akun kas",
  expense_category: "Kategori pengeluaran",
  opname: "Stok opname",
  supplier: "Supplier",
  service_reminder: "Pengingat",
  customer: "Pelanggan",
  review: "Ulasan",
  reminder: "Pengingat",
  campaign: "Kampanye",
  employee: "Karyawan",
  payroll: "Gaji",
  setting: "Pengaturan",
  user: "Pengguna",
};

export default async function AuditPage({ searchParams }: Props) {
  const user = await requireUser("/admin/audit");
  // Data hanya dibaca kalau berhak; query juga memeriksa izin sendiri.
  if (!can(user.role, "audit.read")) return <Forbidden />;
  const params = await searchParams;
  const before = params.sebelum && !Number.isNaN(Date.parse(params.sebelum)) ? new Date(params.sebelum) : undefined;
  const filter = { entity: params.entitas || undefined, actorId: params.oleh || undefined, q: params.q?.trim().slice(0, 60) || undefined, before };
  const [{ items, next }, facets] = await Promise.all([listAuditLogs(user, filter), auditFacets(user)]);
  const filtered = !!(filter.entity || filter.actorId || filter.q);
  const nextHref = next ? `/admin/audit?${new URLSearchParams(Object.entries({ entitas: filter.entity, oleh: filter.actorId, q: filter.q, sebelum: next.toISOString() }).filter((e): e is [string, string] => !!e[1]))}` : null;

  return (
    <div className="space-y-5">
      <PageHeader title="Audit log" description="Semua login dan perubahan data, terbaru di atas. Tidak bisa diubah atau dihapus." />
      <form method="get" className="grid gap-2 sm:flex sm:flex-wrap sm:items-end">
        <label className="text-sm">
          <span className="mb-1 block text-[12px] text-muted-foreground">Data</span>
          <NativeSelect name="entitas" defaultValue={filter.entity ?? ""} className="sm:w-44">
            <option value="">Semua</option>
            {facets.entities.map((e) => (
              <option key={e} value={e}>
                {ENTITY_LABEL[e] ?? e}
              </option>
            ))}
          </NativeSelect>
        </label>
        <label className="text-sm">
          <span className="mb-1 block text-[12px] text-muted-foreground">Oleh</span>
          <NativeSelect name="oleh" defaultValue={filter.actorId ?? ""} className="sm:w-44">
            <option value="">Semua orang</option>
            <option value="sistem">Sistem / pelanggan</option>
            {facets.actors.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </NativeSelect>
        </label>
        <label className="text-sm">
          <span className="mb-1 block text-[12px] text-muted-foreground">Aksi atau ID</span>
          <Input name="q" defaultValue={filter.q} placeholder="Mis. void, payroll" className="sm:w-48" data-search-input />
        </label>
        <div className="flex gap-2">
          <Button type="submit" variant="outline">
            Terapkan
          </Button>
          {filtered ? (
            <Button asChild variant="ghost">
              <Link href="/admin/audit">Reset</Link>
            </Button>
          ) : null}
        </div>
      </form>
      {items.length === 0 ? (
        <Empty className="border bg-card">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <ScrollTextIcon />
            </EmptyMedia>
            <EmptyTitle>{filtered ? "Tidak ada aktivitas yang cocok" : "Belum ada aktivitas tercatat"}</EmptyTitle>
            <EmptyDescription>{filtered ? "Coba longgarkan filternya." : "Setiap login dan perubahan data akan tercatat di sini."}</EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <ul className="divide-y rounded-md border bg-card text-sm">
          {items.map((log) => (
            <li key={log.id} className="px-4 py-2.5">
              <details className="group">
                <summary className="flex cursor-pointer list-none flex-wrap items-baseline gap-x-3 gap-y-0.5 [&::-webkit-details-marker]:hidden">
                  <span className="w-28 shrink-0 text-[12px] text-muted-foreground tabular">
                    {formatDateShort(log.at)} {formatTime(log.at)}
                  </span>
                  <span className="font-mono text-[12px]">{log.action}</span>
                  <span className="min-w-0 flex-1 truncate text-[12px] text-muted-foreground">
                    {ENTITY_LABEL[log.entity] ?? log.entity}
                    {log.entityId ? ` · ${log.entityId}` : ""}
                  </span>
                  <span className="text-[13px]">{log.actor?.name ?? "Sistem"}</span>
                </summary>
                <div className="mt-2 space-y-1 rounded bg-muted/50 p-3 text-[12px]">
                  {log.ip ? <p className="text-muted-foreground">IP {log.ip}</p> : null}
                  <pre className="overflow-x-auto font-mono whitespace-pre-wrap break-all">{log.diff ? JSON.stringify(log.diff, null, 2) : "Tanpa rincian."}</pre>
                </div>
              </details>
            </li>
          ))}
        </ul>
      )}
      {nextHref ? (
        <div className="flex justify-center">
          <Button asChild variant="outline">
            <Link href={nextHref}>Lebih lama →</Link>
          </Button>
        </div>
      ) : null}
    </div>
  );
}
