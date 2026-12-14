import { ArrowDownIcon, ArrowUpIcon, BoxesIcon, ClipboardCheckIcon, SearchIcon } from "lucide-react";
import { ProductThumb } from "@/components/admin/catalog/product-thumb";
import type { Metadata } from "next";
import Link from "next/link";
import { Forbidden } from "@/components/admin/forbidden";
import { StartOpnameButton } from "@/components/admin/inventory/opname-start";
import { PageHeader } from "@/components/admin/page-header";
import { Button } from "@/components/ui/button";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { StatusChip } from "@/components/ui/status-chip";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatDateShort, formatDateTime } from "@/lib/date";
import { formatRupiah } from "@/lib/money";
import { can } from "@/lib/rbac";
import { requireUser } from "@/lib/session";
import { cn } from "@/lib/utils";
import { listMovements, listOpnames, stockOverview } from "@/modules/inventory/queries";
import { MOVEMENT_LABEL, OPNAME_STATUS_LABEL, STOCK_LEVEL_LABEL } from "@/modules/inventory/service";

export const metadata: Metadata = { title: "Stok" };

const TABS = [
  { key: "ringkas", label: "Ringkasan" },
  { key: "mutasi", label: "Mutasi" },
  { key: "opname", label: "Opname" },
] as const;
type Tab = (typeof TABS)[number]["key"];

type Props = { searchParams: Promise<{ t?: string; q?: string; type?: string }> };

export default async function StockPage({ searchParams }: Props) {
  const user = await requireUser("/admin/stok");
  if (!can(user.role, "stock.read")) return <Forbidden description="Halaman stok untuk Pemilik dan Admin. Stok per part bisa dilihat di katalog." />;
  const params = await searchParams;
  const tab: Tab = TABS.find((t) => t.key === params.t)?.key ?? "ringkas";

  return (
    <div className="space-y-5">
      <PageHeader
        title="Stok"
        description="Mutasi, reservasi aktif, dan opname."
        action={
          can(user.role, "purchase.manage") ? (
            <Button asChild variant="outline">
              <Link href="/admin/pembelian/baru">Catat Pembelian</Link>
            </Button>
          ) : null
        }
      />
      <nav aria-label="Bagian stok" className="flex gap-1 border-b">
        {TABS.map((t) => (
          <Link
            key={t.key}
            href={t.key === "ringkas" ? "/admin/stok" : `/admin/stok?t=${t.key}`}
            aria-current={tab === t.key ? "page" : undefined}
            className={cn("-mb-px border-b-2 px-3 py-2 text-sm", tab === t.key ? "border-primary font-medium" : "border-transparent text-muted-foreground hover:text-foreground")}
          >
            {t.label}
          </Link>
        ))}
      </nav>
      {tab === "ringkas" ? <Overview /> : tab === "mutasi" ? <Movements q={params.q} type={params.type} /> : <Opnames canStart={can(user.role, "stock.opname")} />}
    </div>
  );

  async function Overview() {
    const data = await stockOverview(user);
    return (
      <div className="space-y-6">
        <dl className="grid grid-cols-3 gap-3">
          {[
            { label: "Jenis part", value: data.totalProducts },
            { label: "Total unit", value: data.totalUnits },
            { label: "Perlu dibeli", value: data.low.length },
          ].map((s) => (
            <div key={s.label} className="rounded-md border bg-card p-3">
              <dt className="text-[12px] text-muted-foreground">{s.label}</dt>
              <dd className="mt-1 text-xl font-semibold tabular">{s.value}</dd>
            </div>
          ))}
        </dl>
        <section aria-labelledby="menipis" className="space-y-2">
          <h2 id="menipis" className="text-base font-semibold">
            Menipis dan Habis
          </h2>
          {data.low.length === 0 ? (
            <p className="rounded-md border bg-card px-4 py-6 text-center text-sm text-muted-foreground">Semua part di atas stok minimum.</p>
          ) : (
            <div className="overflow-hidden rounded-md border bg-card">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Part</TableHead>
                    <TableHead className="text-right">Tersedia</TableHead>
                    <TableHead className="hidden text-right sm:table-cell">Ditahan</TableHead>
                    <TableHead className="text-right">Minimum</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.low.map((p) => (
                    <TableRow key={p.id}>
                      <TableCell>
                        <div className="flex items-center gap-3">
                          <ProductThumb src={p.photo?.thumb} alt={p.name} />
                          <div className="min-w-0">
                            <span className="block">{p.name}</span>
                            <span className="font-mono text-[12px] text-muted-foreground">{p.sku}</span>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell className="text-right">
                        <StatusChip tone={p.level === "OUT" ? "urgent" : "attention"}>
                          {p.available} · {STOCK_LEVEL_LABEL[p.level]}
                        </StatusChip>
                      </TableCell>
                      <TableCell className="hidden text-right tabular sm:table-cell">{p.reserved}</TableCell>
                      <TableCell className="text-right tabular">{p.minStock}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </section>
        <section aria-labelledby="reservasi" className="space-y-2">
          <h2 id="reservasi" className="text-base font-semibold">
            Reservasi Aktif
          </h2>
          {data.reservations.length === 0 ? (
            <p className="rounded-md border bg-card px-4 py-6 text-center text-sm text-muted-foreground">Tidak ada stok yang sedang ditahan.</p>
          ) : (
            <div className="overflow-hidden rounded-md border bg-card">
              <ul className="divide-y">
                {data.reservations.map((r) => (
                  <li key={r.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5 text-sm">
                    <span className="min-w-0 flex-1">
                      {r.product.name} <span className="text-muted-foreground tabular">× {r.qty}</span>
                    </span>
                    {r.ref ? (
                      <Link href={r.ref.href} className="font-mono text-[13px] hover:underline">
                        {r.ref.code}
                      </Link>
                    ) : (
                      <span className="text-muted-foreground">{r.refType}</span>
                    )}
                    <span className="w-full text-[12px] text-muted-foreground sm:w-auto">{r.expiresAt ? `sampai ${formatDateTime(r.expiresAt)}` : "sampai diputuskan"}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      </div>
    );
  }

  async function Movements({ q, type }: { q?: string; type?: string }) {
    const validType = type && type in MOVEMENT_LABEL ? type : undefined;
    const rows = await listMovements(user, { q, type: validType });
    return (
      <div className="space-y-3">
        <form className="flex flex-wrap gap-2" role="search">
          <input type="hidden" name="t" value="mutasi" />
          <div className="relative w-full sm:w-64">
            <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <Input name="q" defaultValue={q} placeholder="Nama part atau SKU" aria-label="Cari mutasi" className="pl-8" />
          </div>
          <NativeSelect name="type" defaultValue={validType ?? ""} aria-label="Jenis mutasi" className="h-8 w-auto">
            <option value="">Semua jenis</option>
            {Object.entries(MOVEMENT_LABEL).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </NativeSelect>
          <Button type="submit" variant="outline" size="sm">
            Terapkan
          </Button>
        </form>
        {rows.length === 0 ? (
          <Empty className="border">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <BoxesIcon />
              </EmptyMedia>
              <EmptyTitle>Belum ada mutasi</EmptyTitle>
              <EmptyDescription>Mutasi tercatat otomatis dari pembelian, nota, pesanan, dan opname.</EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <div className="overflow-hidden rounded-md border bg-card">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Waktu</TableHead>
                  <TableHead>Part</TableHead>
                  <TableHead className="text-right">Jumlah</TableHead>
                  <TableHead className="hidden md:table-cell">Keterangan</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((m) => (
                  <TableRow key={m.id}>
                    <TableCell className="text-[13px] whitespace-nowrap text-muted-foreground">{formatDateShort(m.at)}</TableCell>
                    <TableCell>
                      <span className="block">{m.product.name}</span>
                      <span className="text-[12px] text-muted-foreground">{MOVEMENT_LABEL[m.type]}</span>
                    </TableCell>
                    <TableCell className={cn("text-right font-medium tabular", m.qty > 0 ? "text-ok" : "text-foreground")}>
                      <span className="inline-flex items-center gap-0.5">
                        {m.qty > 0 ? <ArrowUpIcon className="size-3" aria-hidden /> : <ArrowDownIcon className="size-3" aria-hidden />}
                        {m.qty > 0 ? `+${m.qty}` : m.qty}
                      </span>
                      {m.unitCost !== null ? <span className="block text-[12px] font-normal text-muted-foreground">@ {formatRupiah(m.unitCost)}</span> : null}
                    </TableCell>
                    <TableCell className="hidden text-[13px] text-muted-foreground md:table-cell">
                      {[m.note, m.actor].filter(Boolean).join(" · ") || "–"}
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

  async function Opnames({ canStart }: { canStart: boolean }) {
    const rows = await listOpnames(user);
    const active = rows.find((r) => r.status === "OPEN" || r.status === "SUBMITTED");
    return (
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-muted-foreground">Hitung fisik dengan scan barcode di HP. Selisih berlaku setelah disetujui Pemilik.</p>
          {active ? (
            <Button asChild>
              <Link href={`/admin/stok/opname/${active.id}`}>Lanjutkan {active.code}</Link>
            </Button>
          ) : canStart ? (
            <StartOpnameButton />
          ) : null}
        </div>
        {rows.length === 0 ? (
          <Empty className="border">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <ClipboardCheckIcon />
              </EmptyMedia>
              <EmptyTitle>Belum pernah opname</EmptyTitle>
              <EmptyDescription>Opname sebulan sekali agar stok sistem sama dengan rak.</EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <div className="overflow-hidden rounded-md border bg-card">
            <ul className="divide-y">
              {rows.map((o) => (
                <li key={o.id} className="relative flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 text-sm">
                  <Link href={`/admin/stok/opname/${o.id}`} className="font-mono font-medium after:absolute after:inset-0">
                    {o.code}
                  </Link>
                  <StatusChip tone={o.status === "APPROVED" ? "ok" : o.status === "SUBMITTED" ? "attention" : o.status === "OPEN" ? "info" : "neutral"}>{OPNAME_STATUS_LABEL[o.status]}</StatusChip>
                  <span className="text-muted-foreground tabular">
                    {o.progress.counted}/{o.progress.total} dihitung
                    {o.status !== "OPEN" ? ` · ${o.progress.mismatched} selisih` : ""}
                  </span>
                  <span className="ml-auto text-[12px] text-muted-foreground">{formatDateTime(o.startedAt)}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    );
  }
}
