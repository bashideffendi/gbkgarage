import type { Metadata } from "next";
import { Counter } from "@/components/admin/kasir/counter";
import { Forbidden } from "@/components/admin/forbidden";
import { PageHeader } from "@/components/admin/page-header";
import { can } from "@/lib/rbac";
import { requireUser } from "@/lib/session";
import { listCounterItems } from "@/modules/invoice/queries";

export const metadata: Metadata = { title: "Kasir" };

export default async function CounterPage() {
  const user = await requireUser("/admin/kasir");
  if (!can(user.role, "counter.sell")) return <Forbidden description="Kasir dipakai Pemilik dan Admin." />;
  const items = await listCounterItems(user);
  return (
    <div className="space-y-5">
      <PageHeader title="Kasir" description="Penjualan langsung part dan jasa. Nota terbit dan lunas sekaligus." />
      <Counter items={items} />
    </div>
  );
}
