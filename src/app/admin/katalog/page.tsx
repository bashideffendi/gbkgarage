import { PackageIcon, SearchIcon, WrenchIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { ProductSheet, ServiceSheet, StockAdjustButton } from "@/components/admin/catalog/catalog-forms";
import { ProductThumb } from "@/components/admin/catalog/product-thumb";
import { StockImportButton } from "@/components/admin/catalog/stock-import";
import { Forbidden } from "@/components/admin/forbidden";
import { PageHeader } from "@/components/admin/page-header";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Input } from "@/components/ui/input";
import { StatusChip } from "@/components/ui/status-chip";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatDuration } from "@/lib/date";
import { formatRupiah } from "@/lib/money";
import { can } from "@/lib/rbac";
import { requireUser } from "@/lib/session";
import { cn } from "@/lib/utils";
import { shortGenerationLabel } from "@/modules/catalog/compat";
import { listAdminProducts, listAdminServices, listProductCategories } from "@/modules/catalog/queries";
import { getSetting } from "@/modules/settings/queries";
import { SETTING_KEYS, generationsSchema } from "@/modules/settings/schema";

export const metadata: Metadata = { title: "Katalog" };

type Props = { searchParams: Promise<{ tab?: string; q?: string }> };

export default async function CatalogPage({ searchParams }: Props) {
  const user = await requireUser("/admin/katalog");
  if (!can(user.role, "catalog.write")) return <Forbidden description="Katalog dikelola Pemilik dan Admin." />;
  const params = await searchParams;
  const tab = params.tab === "produk" ? "produk" : "jasa";
  const canCost = can(user.role, "cost.read");
  const canAdjust = can(user.role, "stock.adjust");

  return (
    <div className="space-y-5">
      <PageHeader title="Katalog" description="Jasa dan part yang dipakai di booking, estimasi, kasir, dan toko." />
      <nav aria-label="Jenis katalog" className="flex gap-1 border-b">
        {[
          { key: "jasa", label: "Jasa", icon: WrenchIcon },
          { key: "produk", label: "Produk & Stok", icon: PackageIcon },
        ].map((t) => (
          <Link
            key={t.key}
            href={`/admin/katalog${t.key === "produk" ? "?tab=produk" : ""}`}
            aria-current={tab === t.key ? "page" : undefined}
            className={cn("-mb-px inline-flex min-h-10 items-center gap-1.5 border-b-2 px-3 text-sm", tab === t.key ? "border-primary font-medium" : "border-transparent text-muted-foreground hover:text-foreground")}
          >
            <t.icon className="size-4" aria-hidden /> {t.label}
          </Link>
        ))}
      </nav>
      {tab === "jasa" ? <ServicesTab user={user} /> : <ProductsTab user={user} q={params.q} canCost={canCost} canAdjust={canAdjust} />}
    </div>
  );
}

async function ServicesTab({ user }: { user: Awaited<ReturnType<typeof requireUser>> }) {
  const services = await listAdminServices(user);
  return (
    <div className="space-y-3">
      <div className="flex justify-end">
        <ServiceSheet />
      </div>
      {services.length === 0 ? (
        <Empty className="border">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <WrenchIcon />
            </EmptyMedia>
            <EmptyTitle>Belum ada jasa</EmptyTitle>
            <EmptyDescription>Tambahkan jasa supaya bisa dipilih saat booking dan estimasi.</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <ServiceSheet />
          </EmptyContent>
        </Empty>
      ) : (
        <div className="overflow-hidden rounded-md border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Jasa</TableHead>
                <TableHead className="hidden sm:table-cell">Durasi</TableHead>
                <TableHead className="text-right">Harga</TableHead>
                <TableHead className="w-10">
                  <span className="sr-only">Aksi</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {services.map((s) => (
                <TableRow key={s.id} className={cn(!s.active && "text-muted-foreground")}>
                  <TableCell className="whitespace-normal">
                    <span className="font-medium">{s.name}</span>
                    <span className="block text-[12px] text-muted-foreground">
                      {s.category}
                      {s.kind === "PACKAGE" ? " · Paket" : ""}
                      {!s.showOnWebsite ? " · tidak tampil di website" : ""}
                    </span>
                    {!s.active ? <StatusChip tone="neutral" className="mt-1">Nonaktif</StatusChip> : null}
                  </TableCell>
                  <TableCell className="hidden sm:table-cell">{formatDuration(s.durationMin)}</TableCell>
                  <TableCell className="text-right tabular">
                    {s.priceIsFrom ? <span className="text-[12px] text-muted-foreground">mulai </span> : null}
                    {formatRupiah(s.price)}
                  </TableCell>
                  <TableCell>
                    <ServiceSheet service={s} trigger="icon" />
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

async function ProductsTab({ user, q, canCost, canAdjust }: { user: Awaited<ReturnType<typeof requireUser>>; q?: string; canCost: boolean; canAdjust: boolean }) {
  const [products, categories, generations] = await Promise.all([listAdminProducts(user, q), listProductCategories(), getSetting(SETTING_KEYS.generations, generationsSchema)]);
  const gens = (generations ?? []).map((g) => ({ code: g.code, label: shortGenerationLabel(g.label) }));
  const catName = new Map(categories.map((c) => [c.id, c.name]));
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <form className="relative w-full sm:w-72" role="search">
          <input type="hidden" name="tab" value="produk" />
          <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input name="q" defaultValue={q} placeholder="Cari nama, SKU, barcode" aria-label="Cari produk" className="pl-8" />
        </form>
        <div className="flex gap-2">
          {can(user.role, "stock.import") ? <StockImportButton /> : null}
          <ProductSheet categories={categories} generations={gens} canCost={canCost} />
        </div>
      </div>
      {products.length === 0 ? (
        <Empty className="border">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <PackageIcon />
            </EmptyMedia>
            <EmptyTitle>{q ? "Tidak ada produk yang cocok" : "Belum ada produk"}</EmptyTitle>
            <EmptyDescription>{q ? "Coba kata lain, atau cari dengan SKU." : "Tambahkan part yang dijual atau dipakai di bengkel."}</EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <div className="overflow-hidden rounded-md border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Produk</TableHead>
                <TableHead className="text-right">Stok</TableHead>
                <TableHead className="hidden text-right sm:table-cell">Harga jual</TableHead>
                {canCost ? <TableHead className="hidden text-right md:table-cell">Modal</TableHead> : null}
                <TableHead className="w-20">
                  <span className="sr-only">Aksi</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {products.map((p) => {
                const low = p.onHand <= p.minStock;
                return (
                  <TableRow key={p.id} className={cn(!p.active && "text-muted-foreground")}>
                    <TableCell className="whitespace-normal">
                      <div className="flex items-center gap-3">
                        <ProductThumb src={p.photo?.thumb} alt={p.name} />
                        <div className="min-w-0">
                          <span className="font-medium">{p.name}</span>
                          <span className="block text-[12px] text-muted-foreground">
                            <span className="font-mono">{p.sku}</span> · {catName.get(p.categoryId) ?? "-"}
                            {!p.showInStore ? " · tidak di toko" : ""}
                            {!p.active ? " · nonaktif" : ""}
                          </span>
                          <span className="block text-[12px] tabular sm:hidden">{formatRupiah(p.price)}</span>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className="text-right">
                      <span className={cn("tabular", low && "font-medium text-attention")}>{p.onHand}</span>
                      {p.reserved > 0 ? <span className="block text-[11px] text-muted-foreground tabular">{p.reserved} dipesan</span> : null}
                    </TableCell>
                    <TableCell className="hidden text-right tabular sm:table-cell">{formatRupiah(p.price)}</TableCell>
                    {canCost ? <TableCell className="hidden text-right tabular md:table-cell">{p.costAvg !== null ? formatRupiah(p.costAvg) : "-"}</TableCell> : null}
                    <TableCell>
                      <div className="flex justify-end">
                        {canAdjust ? <StockAdjustButton product={p} /> : null}
                        <ProductSheet product={p} categories={categories} generations={gens} canCost={canCost} trigger="icon" />
                      </div>
                    </TableCell>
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
