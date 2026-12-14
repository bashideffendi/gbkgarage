import { ReceiptIcon, SearchIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Forbidden } from "@/components/admin/forbidden";
import { PageHeader } from "@/components/admin/page-header";
import { Button } from "@/components/ui/button";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Input } from "@/components/ui/input";
import { PlateChip } from "@/components/ui/plate-chip";
import { StatusChip } from "@/components/ui/status-chip";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatDateShort } from "@/lib/date";
import { formatRupiah } from "@/lib/money";
import { can } from "@/lib/rbac";
import { requireUser } from "@/lib/session";
import { cn } from "@/lib/utils";
import { listInvoices, receivableSummary, type InvoiceFilter } from "@/modules/invoice/queries";
import { INVOICE_STATUS_LABEL, INVOICE_STATUS_TONE, remaining } from "@/modules/invoice/service";

export const metadata: Metadata = { title: "Nota" };

const FILTERS: Array<{ key: InvoiceFilter; label: string }> = [
  { key: "semua", label: "Semua" },
  { key: "piutang", label: "Belum lunas" },
  { key: "draf", label: "Draf" },
  { key: "lunas", label: "Lunas" },
  { key: "batal", label: "Batal" },
];

type Props = { searchParams: Promise<{ f?: string; q?: string }> };

export default async function InvoicesPage({ searchParams }: Props) {
  const user = await requireUser("/admin/nota");
  if (!can(user.role, "invoice.read")) return <Forbidden description="Nota dikelola Pemilik dan Admin." />;
  const params = await searchParams;
  const filter = (FILTERS.find((f) => f.key === params.f)?.key ?? "semua") as InvoiceFilter;
  const [rows, recv] = await Promise.all([listInvoices(user, { filter, q: params.q }), receivableSummary(user)]);
  const href = (f: InvoiceFilter) => `/admin/nota?${new URLSearchParams({ ...(f !== "semua" ? { f } : {}), ...(params.q ? { q: params.q } : {}) })}`;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Nota"
        description={recv.count > 0 ? `${recv.count} nota belum lunas, piutang ${formatRupiah(recv.amount)}` : "Semua nota sudah lunas."}
        action={
          <Button asChild>
            <Link href="/admin/kasir">Kasir</Link>
          </Button>
        }
      />
      <div className="flex flex-wrap items-center gap-2">
        <nav aria-label="Filter nota" className="flex flex-wrap gap-1">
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
          {filter !== "semua" ? <input type="hidden" name="f" value={filter} /> : null}
          <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input name="q" defaultValue={params.q} placeholder="Nomor nota, nama, plat" aria-label="Cari nota" className="pl-8" />
        </form>
      </div>
      {rows.length === 0 ? (
        <Empty className="border">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <ReceiptIcon />
            </EmptyMedia>
            <EmptyTitle>{params.q ? "Nota tidak ditemukan" : "Belum ada nota"}</EmptyTitle>
            <EmptyDescription>Nota servis dibuat dari WO yang siap diambil. Penjualan langsung lewat kasir.</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button asChild variant="outline">
              <Link href="/admin/bengkel">Buka papan bengkel</Link>
            </Button>
          </EmptyContent>
        </Empty>
      ) : (
        <div className="overflow-hidden rounded-md border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Nota</TableHead>
                <TableHead className="hidden sm:table-cell">Pelanggan</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Total</TableHead>
                <TableHead className="hidden text-right md:table-cell">Sisa</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((r) => (
                <TableRow key={r.id} className="relative">
                  <TableCell>
                    <Link href={`/admin/nota/${r.id}`} className="font-mono font-medium after:absolute after:inset-0">
                      {r.code}
                    </Link>
                    <span className="block text-[12px] text-muted-foreground">{formatDateShort(r.issuedAt ?? r.createdAt)}</span>
                  </TableCell>
                  <TableCell className="hidden sm:table-cell">
                    <span className="block">{r.customer?.name ?? "Umum"}</span>
                    {r.workOrder ? <PlateChip plate={r.workOrder.vehicle.plate} className="mt-0.5" /> : <span className="text-[12px] text-muted-foreground">Kasir</span>}
                  </TableCell>
                  <TableCell>
                    <StatusChip tone={INVOICE_STATUS_TONE[r.status]}>{INVOICE_STATUS_LABEL[r.status]}</StatusChip>
                    {r.pendingProofs > 0 ? <span className="mt-1 block text-[12px] text-attention">{r.pendingProofs} bukti menunggu</span> : null}
                  </TableCell>
                  <TableCell className="text-right tabular">{formatRupiah(r.total)}</TableCell>
                  <TableCell className="hidden text-right tabular md:table-cell">{r.status === "UNPAID" || r.status === "PARTIAL" ? formatRupiah(remaining(r.total, r.paidTotal)) : "–"}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}
