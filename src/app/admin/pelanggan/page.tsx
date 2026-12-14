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
        <div className="overflow-hidden rounded-md border bg-card">
          <table className="w-full text-sm">
            <thead className="border-b bg-muted/40 text-left text-[12px] text-muted-foreground">
              <tr className="h-9">
                <th scope="col" className="px-4 font-medium">Pelanggan</th>
                <th scope="col" className="hidden px-4 font-medium md:table-cell">Kendaraan</th>
                <th scope="col" className="hidden px-4 text-right font-medium sm:table-cell">Kunjungan</th>
                <th scope="col" className="hidden px-4 text-right font-medium sm:table-cell">Servis Terakhir</th>
                <th scope="col" className="px-4 text-right font-medium">Poin</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {data.items.map((c) => (
                <tr key={c.id} className="relative transition-colors hover:bg-muted/50 has-[a:focus-visible]:bg-muted/60">
                  <td className="px-4 py-2.5">
                    <div className="flex items-center gap-3">
                      <span aria-hidden className="flex size-8 shrink-0 items-center justify-center rounded-full bg-accent text-[12px] font-semibold text-accent-foreground">
                        {initials(c.name)}
                      </span>
                      <div className="min-w-0">
                        <Link href={`/admin/pelanggan/${c.id}`} className="block truncate font-medium outline-none after:absolute after:inset-0">
                          {c.name}
                        </Link>
                        <span className="block text-[12px] text-muted-foreground tabular">
                          {formatPhone(c.phone)}
                          {c.waOptOut ? " · tidak mau dikirimi WA" : ""}
                        </span>
                        {c.vehicles.length > 0 ? (
                          <span className="mt-1 flex flex-wrap gap-1 md:hidden">
                            {c.vehicles.slice(0, 2).map((v) => (
                              <PlateChip key={v.plate} plate={v.plate} />
                            ))}
                          </span>
                        ) : null}
                      </div>
                    </div>
                  </td>
                  <td className="hidden px-4 py-2.5 md:table-cell">
                    <span className="flex flex-wrap gap-1">
                      {c.vehicles.slice(0, 3).map((v) => (
                        <PlateChip key={v.plate} plate={v.plate} />
                      ))}
                      {c.vehicles.length > 3 ? <span className="text-[12px] text-muted-foreground">+{c.vehicles.length - 3}</span> : null}
                      {c.vehicles.length === 0 ? <span className="text-muted-foreground">—</span> : null}
                    </span>
                  </td>
                  <td className="hidden px-4 py-2.5 text-right tabular sm:table-cell">{c._count.workOrders.toLocaleString("id-ID")}</td>
                  <td className="hidden px-4 py-2.5 text-right whitespace-nowrap text-muted-foreground tabular sm:table-cell">
                    {c.lastVisit ? formatDateShort(c.lastVisit) : "—"}
                  </td>
                  <td className="px-4 py-2.5 text-right font-medium tabular">{c.points.toLocaleString("id-ID")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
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

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "?") + (parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? "") : "")).toUpperCase();
}

function chip(active: boolean) {
  return cn("rounded-sm border px-2.5 py-1 text-[13px] transition-colors", active ? "border-foreground/80 bg-foreground text-background" : "bg-card text-muted-foreground hover:border-foreground/30 hover:text-foreground");
}
