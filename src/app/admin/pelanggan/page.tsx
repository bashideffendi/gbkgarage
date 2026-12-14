import { SearchIcon, UsersIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Forbidden } from "@/components/admin/forbidden";
import { PageHeader } from "@/components/admin/page-header";
import { Button } from "@/components/ui/button";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Input } from "@/components/ui/input";
import { PlateChip } from "@/components/ui/plate-chip";
import { formatDateShort } from "@/lib/date";
import { formatPhone } from "@/lib/phone";
import { can } from "@/lib/rbac";
import { requireUser } from "@/lib/session";
import { cn } from "@/lib/utils";
import { listCustomers } from "@/modules/crm/queries";
import { isSegmentKey, SEGMENTS } from "@/modules/crm/service";

export const metadata: Metadata = { title: "Pelanggan" };

type Props = { searchParams: Promise<{ q?: string; segmen?: string; hal?: string }> };

export default async function CustomersPage({ searchParams }: Props) {
  const user = await requireUser("/admin/pelanggan");
  if (!can(user.role, "customer.read")) return <Forbidden description="Data pelanggan untuk Pemilik dan Admin." />;
  const params = await searchParams;
  const segment = isSegmentKey(params.segmen) ? params.segmen : undefined;
  const data = await listCustomers(user, { q: params.q, segment, page: Number(params.hal) || 1 });
  const href = (over: Record<string, string | undefined>) => {
    const q = new URLSearchParams(Object.entries({ q: params.q, segmen: segment, ...over }).filter((e): e is [string, string] => !!e[1]));
    const s = q.toString();
    return `/admin/pelanggan${s ? `?${s}` : ""}`;
  };

  return (
    <div className="space-y-5">
      <PageHeader title="Pelanggan" description={`${data.total.toLocaleString("id-ID")} pelanggan${segment ? ` · ${SEGMENTS.find((s) => s.key === segment)?.label}` : ""}`} />
      <form method="get" action="/admin/pelanggan" className="flex max-w-md gap-2" role="search">
        {segment ? <input type="hidden" name="segmen" value={segment} /> : null}
        <div className="relative flex-1">
          <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input name="q" defaultValue={params.q} placeholder="Nama, nomor HP, atau plat" aria-label="Cari pelanggan" className="pl-8" data-search-input />
        </div>
        <Button type="submit" variant="outline">
          Cari
        </Button>
      </form>
      <nav aria-label="Segmen" className="flex flex-wrap gap-1.5">
        <Link href={href({ segmen: undefined, hal: undefined })} aria-current={!segment ? "page" : undefined} className={chip(!segment)}>
          Semua
        </Link>
        {SEGMENTS.map((s) => (
          <Link key={s.key} href={href({ segmen: s.key, hal: undefined })} aria-current={segment === s.key ? "page" : undefined} className={chip(segment === s.key)} title={s.description}>
            {s.label}
          </Link>
        ))}
      </nav>
      {data.items.length === 0 ? (
        <Empty className="border bg-card">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <UsersIcon />
            </EmptyMedia>
            <EmptyTitle>{params.q ? "Tidak ada yang cocok" : "Belum ada pelanggan di segmen ini"}</EmptyTitle>
            <EmptyDescription>{params.q ? "Coba nama depan saja, 4 digit terakhir nomor HP, atau plat tanpa spasi." : "Pelanggan tercatat otomatis dari booking, check-in, kasir, dan toko."}</EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <ul className="divide-y rounded-md border bg-card">
          {data.items.map((c) => (
            <li key={c.id}>
              <Link href={`/admin/pelanggan/${c.id}`} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 hover:bg-muted/50">
                <span className="min-w-0 flex-1">
                  <span className="block font-medium">{c.name}</span>
                  <span className="block text-[13px] text-muted-foreground tabular">
                    {formatPhone(c.phone)}
                    {c.waOptOut ? " · tidak mau dikirimi WA" : ""}
                  </span>
                </span>
                <span className="flex flex-wrap gap-1">
                  {c.vehicles.slice(0, 3).map((v) => (
                    <PlateChip key={v.plate} plate={v.plate} />
                  ))}
                </span>
                <span className="w-full text-[12px] text-muted-foreground tabular sm:w-40 sm:text-right">
                  {c._count.workOrders} kunjungan · {c.points.toLocaleString("id-ID")} poin
                  <span className="block">{c.lastVisit ? `Terakhir ${formatDateShort(c.lastVisit)}` : "Belum pernah servis"}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {data.pages > 1 ? (
        <nav aria-label="Halaman" className="flex items-center justify-between text-sm">
          {data.page > 1 ? <Link href={href({ hal: String(data.page - 1) })} className="hover:underline">← Sebelumnya</Link> : <span />}
          <span className="text-muted-foreground tabular">
            Halaman {data.page} dari {data.pages}
          </span>
          {data.page < data.pages ? <Link href={href({ hal: String(data.page + 1) })} className="hover:underline">Berikutnya →</Link> : <span />}
        </nav>
      ) : null}
    </div>
  );
}

function chip(active: boolean) {
  return cn("rounded-md border px-2.5 py-1 text-[13px]", active ? "border-primary bg-primary text-primary-foreground" : "bg-card text-muted-foreground hover:text-foreground");
}
