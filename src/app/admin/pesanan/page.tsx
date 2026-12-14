import { PackageIcon, SearchIcon, StoreIcon, TruckIcon } from "lucide-react";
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
import { ORDER_STATUS_LABEL, ORDER_STATUS_TONE } from "@/lib/labels";
import { formatRupiah } from "@/lib/money";
import { can } from "@/lib/rbac";
import { requireUser } from "@/lib/session";
import { cn } from "@/lib/utils";
import { countOrdersNeedingAction, listOrders, type OrderFilter } from "@/modules/order/queries";

export const metadata: Metadata = { title: "Pesanan" };

const FILTERS: Array<{ key: OrderFilter; label: string }> = [
  { key: "aksi", label: "Perlu tindakan" },
  { key: "bayar", label: "Pembayaran" },
  { key: "proses", label: "Diproses" },
  { key: "selesai", label: "Ditutup" },
  { key: "semua", label: "Semua" },
];

type Props = { searchParams: Promise<{ f?: string; q?: string }> };

export default async function OrdersPage({ searchParams }: Props) {
  const user = await requireUser("/admin/pesanan");
  if (!can(user.role, "order.manage")) return <Forbidden description="Pesanan toko dikelola Pemilik dan Admin." />;
  const params = await searchParams;
  const filter = FILTERS.find((f) => f.key === params.f)?.key ?? "aksi";
  const [rows, needs] = await Promise.all([listOrders({ filter, q: params.q }), countOrdersNeedingAction()]);
  const href = (f: OrderFilter) => `/admin/pesanan?${new URLSearchParams({ ...(f !== "aksi" ? { f } : {}), ...(params.q ? { q: params.q } : {}) })}`;

  return (
    <div className="space-y-5">
      <PageHeader title="Pesanan" description={needs > 0 ? `${needs} pesanan perlu tindakan` : "Tidak ada pesanan yang menunggu tim."} />
      <div className="flex flex-wrap items-center gap-2">
        <nav aria-label="Filter pesanan" className="flex flex-wrap gap-1">
          {FILTERS.map((f) => (
            <Link
              key={f.key}
              href={href(f.key)}
              aria-current={filter === f.key ? "page" : undefined}
              className={cn("rounded-full border px-3 py-1 text-sm", filter === f.key ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted")}
            >
              {f.label}
            </Link>
          ))}
        </nav>
        <form className="relative ml-auto w-full sm:w-64" role="search">
          {filter !== "aksi" ? <input type="hidden" name="f" value={filter} /> : null}
          <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input name="q" defaultValue={params.q} placeholder="Nomor pesanan, nama, resi" aria-label="Cari pesanan" className="pl-8" />
        </form>
      </div>
      {rows.length === 0 ? (
        <Empty className="border">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <PackageIcon />
            </EmptyMedia>
            <EmptyTitle>{params.q ? "Pesanan tidak ditemukan" : filter === "aksi" ? "Semua pesanan sudah ditangani" : "Belum ada pesanan"}</EmptyTitle>
            <EmptyDescription>Pesanan masuk dari toko online. Pastikan produk tampil di toko dan stoknya cukup.</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button asChild variant="outline">
              <Link href="/admin/produk">Kelola produk</Link>
            </Button>
          </EmptyContent>
        </Empty>
      ) : (
        <div className="overflow-hidden rounded-md border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Pesanan</TableHead>
                <TableHead className="hidden sm:table-cell">Pelanggan</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Total</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((r) => {
                const total = r.shippingCost === null ? null : r.itemsTotal + r.shippingCost;
                return (
                  <TableRow key={r.id} className="relative">
                    <TableCell>
                      <Link href={`/admin/pesanan/${r.id}`} className="font-mono font-medium after:absolute after:inset-0">
                        {r.code}
                      </Link>
                      <span className="flex items-center gap-1 text-[12px] text-muted-foreground">
                        {r.fulfillment === "SHIP" ? <TruckIcon className="size-3" aria-hidden /> : <StoreIcon className="size-3" aria-hidden />}
                        {formatDateShort(r.createdAt)} · {r._count.items} barang
                      </span>
                    </TableCell>
                    <TableCell className="hidden sm:table-cell">{r.customer.name}</TableCell>
                    <TableCell>
                      <StatusChip tone={r.status === "AWAITING_PAYMENT" && r.shippingCost === null ? "urgent" : ORDER_STATUS_TONE[r.status]}>
                        {r.status === "AWAITING_PAYMENT" && r.shippingCost === null ? "Isi ongkir" : ORDER_STATUS_LABEL[r.status]}
                      </StatusChip>
                    </TableCell>
                    <TableCell className="text-right tabular">{total === null ? <span className="text-muted-foreground">{formatRupiah(r.itemsTotal)} + ongkir</span> : formatRupiah(total)}</TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}
