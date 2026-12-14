import { ArrowLeftIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Forbidden } from "@/components/admin/forbidden";
import { PurchaseForm } from "@/components/admin/inventory/purchase-form";
import { SupplierDialog } from "@/components/admin/inventory/supplier-dialog";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { wibDateKey } from "@/lib/date";
import { can } from "@/lib/rbac";
import { requireUser } from "@/lib/session";
import { listCashAccounts } from "@/modules/invoice/queries";
import { listPurchaseProducts, listSuppliers } from "@/modules/inventory/queries";

export const metadata: Metadata = { title: "Pembelian baru" };

export default async function NewPurchasePage() {
  const user = await requireUser("/admin/pembelian/baru");
  if (!can(user.role, "purchase.manage")) return <Forbidden description="Pembelian stok hanya untuk Pemilik." />;
  const [products, suppliers, accounts] = await Promise.all([listPurchaseProducts(user), listSuppliers(user, { activeOnly: true }), listCashAccounts(user)]);

  return (
    <div className="space-y-5">
      <div>
        <Link href="/admin/pembelian" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeftIcon className="size-4" aria-hidden /> Pembelian
        </Link>
        <h1 className="mt-2 text-xl font-semibold tracking-tight">Pembelian baru</h1>
        <p className="mt-0.5 text-sm text-muted-foreground">Stok bertambah dan harga modal rata-rata dihitung ulang saat disimpan.</p>
      </div>
      {suppliers.length === 0 ? (
        <Empty className="border">
          <EmptyHeader>
            <EmptyTitle>Tambahkan supplier dulu</EmptyTitle>
            <EmptyDescription>Setiap pembelian dicatat atas nama supplier.</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <SupplierDialog />
          </EmptyContent>
        </Empty>
      ) : (
        <PurchaseForm products={products} suppliers={suppliers} accounts={accounts} today={wibDateKey(new Date())} />
      )}
    </div>
  );
}
