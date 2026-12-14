import { PlusIcon, SearchIcon, TruckIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Forbidden } from "@/components/admin/forbidden";
import { PageHeader } from "@/components/admin/page-header";
import { Button } from "@/components/ui/button";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Input } from "@/components/ui/input";
import { StatusChip } from "@/components/ui/status-chip";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatDateShort } from "@/lib/date";
import { formatRupiah } from "@/lib/money";
import { can } from "@/lib/rbac";
import { requireUser } from "@/lib/session";
import { cn } from "@/lib/utils";
import { listPurchases, purchaseSummary } from "@/modules/inventory/queries";

export const metadata: Metadata = { title: "Pembelian" };

type Props = { searchParams: Promise<{ q?: string; f?: string }> };

export default async function PurchasesPage({ searchParams }: Props) {
  const user = await requireUser("/admin/pembelian");
  if (!can(user.role, "purchase.manage")) return <Forbidden description="Pembelian stok hanya untuk Pemilik." />;
  const params = await searchParams;
  const unpaid = params.f === "utang";
  const [rows, sum] = await Promise.all([listPurchases(user, { q: params.q, unpaid }), purchaseSummary(user)]);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Pembelian"
        description={`Bulan ini ${formatRupiah(sum.monthTotal)}${sum.unpaidCount > 0 ? ` · utang ke supplier ${formatRupiah(sum.unpaidTotal)} (${sum.unpaidCount})` : ""}`}
        action={
          <Button asChild>
            <Link href="/admin/pembelian/baru">
              <PlusIcon aria-hidden /> Pembelian baru
            </Link>
          </Button>
        }
      />
      <div className="flex flex-wrap items-center gap-2">
        <nav aria-label="Filter pembelian" className="flex gap-1">
          {[
            { key: "", label: "Semua" },
            { key: "utang", label: "Belum dibayar" },
          ].map((f) => (
            <Link
              key={f.key}
              href={f.key ? `/admin/pembelian?f=${f.key}` : "/admin/pembelian"}
              aria-current={(params.f ?? "") === f.key ? "page" : undefined}
              className={cn("rounded-full border px-3 py-1 text-sm", (params.f ?? "") === f.key ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted")}
            >
              {f.label}
            </Link>
          ))}
        </nav>
        <Link href="/admin/supplier" className="text-sm text-muted-foreground underline-offset-2 hover:underline">
          Kelola supplier
        </Link>
        <form className="relative ml-auto w-full sm:w-64" role="search">
          {unpaid ? <input type="hidden" name="f" value="utang" /> : null}
          <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input name="q" defaultValue={params.q} placeholder="Nomor atau supplier" aria-label="Cari pembelian" className="pl-8" />
        </form>
      </div>
      {rows.length === 0 ? (
        <Empty className="border">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <TruckIcon />
            </EmptyMedia>
            <EmptyTitle>{params.q || unpaid ? "Tidak ada pembelian yang cocok" : "Belum ada pembelian"}</EmptyTitle>
            <EmptyDescription>Catat part yang dibeli dari supplier supaya stok dan harga modal selalu akurat.</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button asChild>
              <Link href="/admin/pembelian/baru">Catat pembelian</Link>
            </Button>
          </EmptyContent>
        </Empty>
      ) : (
        <div className="overflow-hidden rounded-md border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Pembelian</TableHead>
                <TableHead className="hidden sm:table-cell">Supplier</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Total</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((r) => (
                <TableRow key={r.id} className="relative">
                  <TableCell>
                    <Link href={`/admin/pembelian/${r.id}`} className="font-mono font-medium after:absolute after:inset-0">
                      {r.code}
                    </Link>
                    <span className="block text-[12px] text-muted-foreground">
                      {formatDateShort(r.date)} · {r._count.items} part
                    </span>
                  </TableCell>
                  <TableCell className="hidden sm:table-cell">{r.supplier.name}</TableCell>
                  <TableCell>{r.paidAt ? <StatusChip tone="ok">Lunas</StatusChip> : <StatusChip tone="attention">Belum dibayar</StatusChip>}</TableCell>
                  <TableCell className="text-right tabular">{formatRupiah(r.total)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}
