import { FactoryIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Forbidden } from "@/components/admin/forbidden";
import { SupplierDialog } from "@/components/admin/inventory/supplier-dialog";
import { PageHeader } from "@/components/admin/page-header";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { StatusChip } from "@/components/ui/status-chip";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatDateShort } from "@/lib/date";
import { formatRupiah } from "@/lib/money";
import { formatPhone } from "@/lib/phone";
import { can } from "@/lib/rbac";
import { requireUser } from "@/lib/session";
import { listSuppliers } from "@/modules/inventory/queries";

export const metadata: Metadata = { title: "Supplier" };

export default async function SuppliersPage() {
  const user = await requireUser("/admin/supplier");
  if (!can(user.role, "purchase.manage")) return <Forbidden description="Supplier dan pembelian stok hanya untuk Pemilik." />;
  const rows = await listSuppliers(user);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Supplier"
        description={
          <>
            Pemasok part. Catat pembelian di <Link href="/admin/pembelian" className="underline underline-offset-2">Pembelian</Link>.
          </>
        }
        action={<SupplierDialog />}
      />
      {rows.length === 0 ? (
        <Empty className="border">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <FactoryIcon />
            </EmptyMedia>
            <EmptyTitle>Belum ada supplier</EmptyTitle>
            <EmptyDescription>Tambahkan toko atau distributor tempat bengkel membeli part.</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <SupplierDialog />
          </EmptyContent>
        </Empty>
      ) : (
        <div className="overflow-hidden rounded-md border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Nama</TableHead>
                <TableHead className="hidden sm:table-cell">Kontak</TableHead>
                <TableHead className="text-right">Total beli</TableHead>
                <TableHead className="hidden text-right md:table-cell">Terakhir</TableHead>
                <TableHead className="w-10">
                  <span className="sr-only">Aksi</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((r) => (
                <TableRow key={r.id} className={r.active ? undefined : "opacity-60"}>
                  <TableCell>
                    <span className="font-medium">{r.name}</span>
                    {!r.active ? (
                      <StatusChip tone="neutral" className="ml-2">
                        Nonaktif
                      </StatusChip>
                    ) : null}
                    {r.address ? <span className="block text-[12px] text-muted-foreground">{r.address}</span> : null}
                  </TableCell>
                  <TableCell className="hidden sm:table-cell">{r.phone ? formatPhone(r.phone) : <span className="text-muted-foreground">–</span>}</TableCell>
                  <TableCell className="text-right tabular">
                    {formatRupiah(r.totalPurchased)}
                    <span className="block text-[12px] text-muted-foreground">{r._count.purchases} pembelian</span>
                  </TableCell>
                  <TableCell className="hidden text-right md:table-cell">{r.lastPurchase ? formatDateShort(r.lastPurchase) : "–"}</TableCell>
                  <TableCell>
                    <SupplierDialog supplier={r} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}
