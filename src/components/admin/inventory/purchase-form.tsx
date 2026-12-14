"use client";

import { ScanBarcodeIcon, SearchIcon, Trash2Icon } from "lucide-react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { formatRupiah } from "@/lib/money";
import { createPurchase } from "@/modules/inventory/actions";
import { movingAverageCost } from "@/modules/inventory/service";

const CameraScanner = dynamic(() => import("@/components/admin/wo/camera-scanner").then((m) => m.CameraScanner), { ssr: false });

type Product = { id: string; sku: string; barcode: string | null; name: string; unit: string; onHand: number; costAvg: number };
type Line = { productId: string; qty: string; unitCost: string };

const toInt = (v: string) => Number(v.replace(/\D/g, "") || "0");

export function PurchaseForm({
  products,
  suppliers,
  accounts,
  today,
}: {
  products: Product[];
  suppliers: Array<{ id: string; name: string }>;
  accounts: Array<{ id: string; name: string }>;
  today: string;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [supplierId, setSupplierId] = useState(suppliers[0]?.id ?? "");
  const [date, setDate] = useState(today);
  const [accountId, setAccountId] = useState(accounts[0]?.id ?? "");
  const [note, setNote] = useState("");
  const [lines, setLines] = useState<Line[]>([]);
  const [q, setQ] = useState("");
  const [scan, setScan] = useState(false);
  const byId = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);

  const matches = useMemo(() => {
    const term = q.trim().toLowerCase();
    if (term.length < 2) return [];
    return products.filter((p) => p.name.toLowerCase().includes(term) || p.sku.toLowerCase().includes(term) || p.barcode === term).slice(0, 8);
  }, [q, products]);

  function add(p: Product) {
    setLines((ls) => (ls.some((l) => l.productId === p.id) ? ls : [...ls, { productId: p.id, qty: "1", unitCost: p.costAvg > 0 ? String(p.costAvg) : "" }]));
    setQ("");
  }

  function onScan(code: string) {
    const p = products.find((x) => x.barcode === code || x.sku === code);
    if (!p) {
      toast.error(`Barcode ${code} belum terdaftar di katalog.`);
      return;
    }
    add(p);
    toast.success(`${p.name} ditambahkan.`);
  }

  const total = lines.reduce((s, l) => s + toInt(l.qty) * toInt(l.unitCost), 0);

  function submit() {
    if (!supplierId) return toast.error("Pilih supplier dulu.");
    if (lines.length === 0) return toast.error("Tambahkan minimal satu barang.");
    if (lines.some((l) => toInt(l.qty) <= 0)) return toast.error("Jumlah setiap barang minimal 1.");
    start(async () => {
      const res = await createPurchase({
        supplierId,
        date,
        accountId,
        note,
        lines: lines.map((l) => ({ productId: l.productId, qty: toInt(l.qty), unitCost: toInt(l.unitCost) })),
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(`Pembelian ${res.data.code} tersimpan. Stok dan harga modal diperbarui.`);
      router.push(`/admin/pembelian/${res.data.id}`);
    });
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
      <div className="space-y-4">
        <div className="relative">
          <div className="flex gap-2">
            <div className="relative flex-1">
              <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
              <Input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    const exact = products.find((p) => p.barcode === q.trim() || p.sku.toLowerCase() === q.trim().toLowerCase());
                    if (exact) add(exact);
                    else if (matches[0]) add(matches[0]);
                  }
                }}
                placeholder="Cari part: nama, SKU, atau scan barcode"
                aria-label="Cari part"
                className="h-10 pl-8"
              />
            </div>
            <Button type="button" variant="outline" className="h-10" onClick={() => setScan((s) => !s)} aria-pressed={scan}>
              <ScanBarcodeIcon aria-hidden /> <span className="hidden sm:inline">Scan</span>
            </Button>
          </div>
          {matches.length > 0 ? (
            <ul role="listbox" aria-label="Hasil cari" className="absolute inset-x-0 top-11 z-10 max-h-72 overflow-y-auto rounded-md border bg-popover shadow-md">
              {matches.map((p) => (
                <li key={p.id}>
                  <button type="button" role="option" aria-selected={false} onClick={() => add(p)} className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm hover:bg-muted">
                    <span className="min-w-0">
                      <span className="block truncate">{p.name}</span>
                      <span className="font-mono text-[12px] text-muted-foreground">{p.sku}</span>
                    </span>
                    <span className="shrink-0 text-[12px] text-muted-foreground tabular">
                      stok {p.onHand} · modal {formatRupiah(p.costAvg)}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
        {scan ? (
          <div className="overflow-hidden rounded-md border">
            <CameraScanner onResult={onScan} />
          </div>
        ) : null}

        <div className="overflow-hidden rounded-md border bg-card">
          {lines.length === 0 ? (
            <p className="px-4 py-10 text-center text-sm text-muted-foreground">Cari atau scan part yang dibeli. Harga beli terisi harga modal terakhir; ubah sesuai nota supplier.</p>
          ) : (
            <ul className="divide-y">
              {lines.map((l, idx) => {
                const p = byId.get(l.productId)!;
                const qty = toInt(l.qty);
                const cost = toInt(l.unitCost);
                const nextAvg = qty > 0 ? movingAverageCost(p.onHand, p.costAvg, qty, cost) : p.costAvg;
                const update = (patch: Partial<Line>) => setLines((ls) => ls.map((x, i) => (i === idx ? { ...x, ...patch } : x)));
                return (
                  <li key={l.productId} className="grid gap-2 px-4 py-3 sm:grid-cols-[minmax(0,1fr)_80px_130px_110px_auto] sm:items-center">
                    <div className="min-w-0 text-sm">
                      <p className="truncate font-medium">{p.name}</p>
                      <p className="text-[12px] text-muted-foreground tabular">
                        {p.sku} · stok {p.onHand} → {p.onHand + qty} · modal {formatRupiah(p.costAvg)} → {formatRupiah(nextAvg)}
                      </p>
                    </div>
                    <Input aria-label={`Jumlah ${p.name}`} inputMode="numeric" value={l.qty} onChange={(e) => update({ qty: e.target.value })} className="tabular" />
                    <Input aria-label={`Harga beli ${p.name}`} inputMode="numeric" value={l.unitCost} onChange={(e) => update({ unitCost: e.target.value })} placeholder="Harga/unit" className="tabular" />
                    <p className="text-right text-sm font-medium tabular">{formatRupiah(qty * cost)}</p>
                    <Button type="button" variant="ghost" size="icon" aria-label={`Hapus ${p.name}`} onClick={() => setLines((ls) => ls.filter((_, i) => i !== idx))}>
                      <Trash2Icon aria-hidden />
                    </Button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>

      <aside className="space-y-4 lg:sticky lg:top-20 lg:self-start">
        <div className="space-y-4 rounded-md border bg-card p-4">
          <Field>
            <FieldLabel htmlFor="pur-supplier">Supplier</FieldLabel>
            <NativeSelect id="pur-supplier" value={supplierId} onChange={(e) => setSupplierId(e.target.value)} className="h-9">
              {suppliers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </NativeSelect>
          </Field>
          <Field>
            <FieldLabel htmlFor="pur-date">Tanggal nota supplier</FieldLabel>
            <Input id="pur-date" type="date" value={date} max={today} onChange={(e) => setDate(e.target.value)} />
          </Field>
          <Field>
            <FieldLabel htmlFor="pur-account">Dibayar dari</FieldLabel>
            <NativeSelect id="pur-account" value={accountId} onChange={(e) => setAccountId(e.target.value)} className="h-9">
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
              <option value="">Belum dibayar (utang)</option>
            </NativeSelect>
            <FieldDescription>Tercatat sebagai kas keluar pembelian, bukan pengeluaran.</FieldDescription>
          </Field>
          <Field>
            <FieldLabel htmlFor="pur-note">Catatan</FieldLabel>
            <Textarea id="pur-note" rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Nomor nota supplier" />
          </Field>
          <div className="flex items-baseline justify-between border-t pt-3">
            <span className="font-semibold">Total</span>
            <span className="text-lg font-semibold tabular">{formatRupiah(total)}</span>
          </div>
          <Button className="w-full" onClick={submit} disabled={pending || lines.length === 0}>
            {pending ? <Spinner /> : null}
            Simpan pembelian
          </Button>
        </div>
      </aside>
    </div>
  );
}
