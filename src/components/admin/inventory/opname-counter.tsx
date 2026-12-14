"use client";

import { CheckIcon, MinusIcon, PlusIcon, ScanBarcodeIcon, SearchIcon } from "lucide-react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useMemo, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { approveOpname, cancelOpname, recordOpnameCount, reopenOpname, submitOpname } from "@/modules/inventory/actions";

const CameraScanner = dynamic(() => import("@/components/admin/wo/camera-scanner").then((m) => m.CameraScanner), { ssr: false });

type Item = { id: string; countedQty: number | null; systemQty: number | null; diff: number | null; product: { id: string; sku: string; barcode: string | null; name: string; unit: string } };

/**
 * Layar hitung opname untuk HP: scan barcode → part terpilih → isi jumlah → simpan (optimistic).
 * Stok sistem tidak ditampilkan selama dihitung (blind count).
 */
export function OpnameCounter({ opnameId, items: initial, editable }: { opnameId: string; items: Item[]; editable: boolean }) {
  const [counts, setCounts] = useState(() => new Map(initial.map((i) => [i.product.id, i.countedQty])));
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<"belum" | "sudah" | "semua">("belum");
  const [active, setActive] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [scan, setScan] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const visible = useMemo(() => {
    const term = q.trim().toLowerCase();
    return initial.filter((i) => {
      const c = counts.get(i.product.id) ?? null;
      if (filter === "belum" && c !== null) return false;
      if (filter === "sudah" && c === null) return false;
      return !term || i.product.name.toLowerCase().includes(term) || i.product.sku.toLowerCase().includes(term) || i.product.barcode === term;
    });
  }, [initial, counts, q, filter]);
  const counted = [...counts.values()].filter((v) => v !== null).length;

  function open(productId: string) {
    setActive(productId);
    const c = counts.get(productId);
    setDraft(c === null || c === undefined ? "" : String(c));
    setTimeout(() => inputRef.current?.select(), 50);
  }

  function onScan(code: string) {
    const item = initial.find((i) => i.product.barcode === code || i.product.sku === code);
    if (!item) {
      toast.error(`Barcode ${code} tidak ada di daftar opname.`);
      return;
    }
    open(item.product.id);
  }

  async function save(productId: string, value: number | null) {
    const prev = counts.get(productId) ?? null;
    setCounts((m) => new Map(m).set(productId, value));
    setActive(null);
    const res = await recordOpnameCount({ opnameId, productId, countedQty: value });
    if (!res.ok) {
      setCounts((m) => new Map(m).set(productId, prev));
      toast.error(res.error);
    }
  }

  const activeItem = initial.find((i) => i.product.id === active);

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari part atau SKU" aria-label="Cari part" className="h-10 pl-8" />
        </div>
        {editable ? (
          <Button variant={scan ? "default" : "outline"} className="h-10" onClick={() => setScan((s) => !s)} aria-pressed={scan}>
            <ScanBarcodeIcon aria-hidden /> Scan
          </Button>
        ) : null}
      </div>
      {scan && editable ? (
        <div className="overflow-hidden rounded-md border">
          <CameraScanner onResult={onScan} paused={active !== null} />
        </div>
      ) : null}
      <div className="flex items-center justify-between gap-2">
        <nav aria-label="Saring" className="flex gap-1">
          {(["belum", "sudah", "semua"] as const).map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFilter(f)}
              aria-pressed={filter === f}
              className={cn("rounded-full border px-3 py-1 text-sm", filter === f ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted")}
            >
              {f === "belum" ? "Belum dihitung" : f === "sudah" ? "Sudah" : "Semua"}
            </button>
          ))}
        </nav>
        <span className="text-sm text-muted-foreground tabular">
          {counted}/{initial.length}
        </span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden>
        <div className="h-full bg-primary transition-[width]" style={{ width: `${initial.length ? (counted / initial.length) * 100 : 0}%` }} />
      </div>
      <ul className="divide-y overflow-hidden rounded-md border bg-card">
        {visible.length === 0 ? (
          <li className="px-4 py-8 text-center text-sm text-muted-foreground">{filter === "belum" ? "Semua part sudah dihitung." : "Tidak ada part yang cocok."}</li>
        ) : (
          visible.slice(0, 200).map((i) => {
            const c = counts.get(i.product.id) ?? null;
            const diff = i.systemQty !== null && c !== null ? c - i.systemQty : null;
            return (
              <li key={i.id}>
                <button type="button" disabled={!editable} onClick={() => open(i.product.id)} className="flex w-full items-center gap-3 px-4 py-3 text-left text-sm enabled:hover:bg-muted/60">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate">{i.product.name}</span>
                    <span className="font-mono text-[12px] text-muted-foreground">{i.product.sku}</span>
                  </span>
                  {i.systemQty !== null ? <span className="text-[12px] text-muted-foreground tabular">sistem {i.systemQty}</span> : null}
                  {c === null ? (
                    <span className="text-[13px] text-muted-foreground">–</span>
                  ) : (
                    <span className={cn("min-w-12 text-right font-semibold tabular", diff !== null && diff !== 0 ? (diff < 0 ? "text-urgent" : "text-attention") : "")}>
                      {c}
                      {diff !== null && diff !== 0 ? <span className="block text-[11px] font-normal">{diff > 0 ? `+${diff}` : diff}</span> : null}
                    </span>
                  )}
                </button>
              </li>
            );
          })
        )}
      </ul>

      <Dialog open={active !== null} onOpenChange={(o) => !o && setActive(null)}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>{activeItem?.product.name}</DialogTitle>
            <DialogDescription>Jumlah fisik di rak ({activeItem?.product.unit}).</DialogDescription>
          </DialogHeader>
          <form
            id="count-form"
            onSubmit={(e) => {
              e.preventDefault();
              if (!active) return;
              const n = Number(draft);
              if (draft.trim() === "" || !Number.isInteger(n) || n < 0) return toast.error("Isi bilangan bulat 0 atau lebih.");
              void save(active, n);
            }}
            className="flex items-center justify-center gap-3"
          >
            <Button type="button" variant="outline" size="icon" className="size-12" aria-label="Kurangi" onClick={() => setDraft((d) => String(Math.max(0, (Number(d) || 0) - 1)))}>
              <MinusIcon aria-hidden />
            </Button>
            <Input ref={inputRef} value={draft} onChange={(e) => setDraft(e.target.value.replace(/\D/g, ""))} inputMode="numeric" aria-label="Jumlah fisik" className="h-14 w-24 text-center text-2xl font-semibold tabular" autoFocus />
            <Button type="button" variant="outline" size="icon" className="size-12" aria-label="Tambah" onClick={() => setDraft((d) => String((Number(d) || 0) + 1))}>
              <PlusIcon aria-hidden />
            </Button>
          </form>
          <DialogFooter className="gap-2 sm:justify-between">
            {active && counts.get(active) !== null ? (
              <Button variant="ghost" onClick={() => active && void save(active, null)}>
                Hapus Hitungan
              </Button>
            ) : (
              <span />
            )}
            <Button type="submit" form="count-form" className="h-11">
              <CheckIcon aria-hidden /> Simpan
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export function OpnameFlowActions({ opnameId, status, canApprove, mismatched }: { opnameId: string; status: string; canApprove: boolean; mismatched: number }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [confirm, setConfirm] = useState(false);
  function run(fn: () => Promise<{ ok: boolean; error?: string }>, success: string, after?: () => void) {
    start(async () => {
      const res = await fn();
      if (!res.ok) toast.error(res.error ?? "Gagal.");
      else {
        toast.success(success);
        after?.();
        router.refresh();
      }
    });
  }
  return (
    <div className="flex flex-wrap gap-2">
      {status === "OPEN" ? (
        <Button disabled={pending} onClick={() => run(() => submitOpname({ opnameId }), "Opname diajukan ke Pemilik.")}>
          Ajukan Hasil Hitung
        </Button>
      ) : null}
      {status === "SUBMITTED" && canApprove ? (
        <>
          <Button disabled={pending} onClick={() => setConfirm(true)}>
            Setujui {mismatched} selisih
          </Button>
          <Button variant="outline" disabled={pending} onClick={() => run(() => reopenOpname({ opnameId }), "Opname dibuka lagi untuk dihitung ulang.")}>
            Hitung Ulang
          </Button>
        </>
      ) : null}
      {status === "OPEN" || status === "SUBMITTED" ? (
        <Button variant="ghost" className="text-destructive" disabled={pending} onClick={() => run(() => cancelOpname({ opnameId }), "Opname dibatalkan.")}>
          Batalkan Opname
        </Button>
      ) : null}
      <Dialog open={confirm} onOpenChange={setConfirm}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Setujui Opname?</DialogTitle>
            <DialogDescription>{mismatched} part akan disesuaikan stoknya dengan mutasi Opname. Part yang tidak dihitung tidak berubah.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirm(false)}>
              Kembali
            </Button>
            <Button disabled={pending} onClick={() => run(() => approveOpname({ opnameId }), "Stok disesuaikan.", () => setConfirm(false))}>
              Setujui
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
