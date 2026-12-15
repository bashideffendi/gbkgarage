"use client";

import { ProductThumb } from "@/components/admin/catalog/product-thumb";
import { MinusIcon, PlusIcon, ScanLineIcon, SearchIcon, Trash2Icon, UserIcon, XIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { CameraScanner, SCAN_SHEET_CLASS } from "@/components/admin/wo/camera-scanner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Kbd } from "@/components/ui/kbd";
import { Label } from "@/components/ui/label";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Spinner } from "@/components/ui/spinner";
import { formatPhone } from "@/lib/phone";
import { formatRupiah, parseRupiah } from "@/lib/money";
import { cn } from "@/lib/utils";
import { counterSale, findCustomers, type CustomerHit } from "@/modules/invoice/actions";
import type { CounterItem } from "@/modules/invoice/queries";
import { cashChange, computeTotals, PAYMENT_METHOD_LABEL, type PaymentMethod } from "@/modules/invoice/service";
import { DEFAULT_LOYALTY, maxRedeemablePoints } from "@/modules/loyalty/service";

type Line = CounterItem & { qty: number };

/**
 * Kasir (SPEC 7.6). Shortcut: F2 / "/" cari, Enter tambah hasil teratas (atau barcode persis),
 * F4 pelanggan, F8 metode bayar, F9 uang diterima, F12 / Ctrl+Enter bayar, Esc kosongkan pencarian.
 */
export function Counter({ items }: { items: CounterItem[] }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [cart, setCart] = useState<Line[]>([]);
  const [customer, setCustomer] = useState<CustomerHit | null>(null);
  const [custQuery, setCustQuery] = useState("");
  const [custHits, setCustHits] = useState<CustomerHit[]>([]);
  const [discount, setDiscount] = useState("");
  const [points, setPoints] = useState("");
  const [method, setMethod] = useState<PaymentMethod>("CASH");
  const [given, setGiven] = useState("");
  const [scan, setScan] = useState(false);
  const [pending, start] = useTransition();
  const searchRef = useRef<HTMLInputElement>(null);
  const custRef = useRef<HTMLInputElement>(null);
  const givenRef = useRef<HTMLInputElement>(null);

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (q.length < 2) return [];
    return items.filter((i) => i.name.toLowerCase().includes(q) || i.code.toLowerCase().includes(q) || i.barcode === query.trim()).slice(0, 8);
  }, [items, query]);

  const lines = cart.map((l) => ({ qty: l.qty, unitPrice: l.price, discount: 0 }));
  const disc = parseRupiah(discount || "0") ?? 0;
  const pts = Number(points || 0);
  const subtotal = lines.reduce((s, l) => s + l.qty * l.unitPrice, 0);
  const maxPts = customer ? maxRedeemablePoints(subtotal - disc, customer.points) : 0;
  const totals = computeTotals({ items: lines, discount: disc, pointsRedeemed: pts }, DEFAULT_LOYALTY, customer?.points ?? 0);
  const total = totals.ok ? totals.totals.total : null;
  const change = method === "CASH" && given && total !== null ? cashChange(parseRupiah(given) ?? 0, total) : null;

  function add(item: CounterItem) {
    setCart((c) => {
      const found = c.find((l) => l.kind === item.kind && l.id === item.id);
      const nextQty = (found?.qty ?? 0) + 1;
      if (item.available !== null && nextQty > item.available) {
        toast.error(`Stok ${item.name} tersisa ${item.available}.`);
        return c;
      }
      return found ? c.map((l) => (l === found ? { ...l, qty: nextQty } : l)) : [...c, { ...item, qty: 1 }];
    });
    setQuery("");
    searchRef.current?.focus();
  }

  function setQty(line: Line, qty: number) {
    if (qty < 1) return setCart((c) => c.filter((l) => l !== line));
    if (line.available !== null && qty > line.available) return toast.error(`Stok ${line.name} tersisa ${line.available}.`);
    setCart((c) => c.map((l) => (l === line ? { ...l, qty } : l)));
  }

  function byCode(code: string) {
    const text = code.trim();
    const hit = items.find((i) => i.barcode === text || i.code.toLowerCase() === text.toLowerCase());
    if (hit) add(hit);
    else toast.error(`Kode ${text} tidak ada di katalog.`);
  }

  // Cari pelanggan (debounce 250 ms).
  useEffect(() => {
    const q = custQuery.trim();
    if (q.length < 3) return;
    const t = setTimeout(async () => {
      const res = await findCustomers(q);
      if (res.ok) setCustHits(res.data);
    }, 250);
    return () => clearTimeout(t);
  }, [custQuery]);

  function pay() {
    if (cart.length === 0) return toast.error("Keranjang masih kosong.");
    if (!totals.ok) return toast.error(totals.reason);
    if (method === "CASH" && given && change === null) return toast.error("Uang diterima kurang dari total.");
    start(async () => {
      const res = await counterSale({
        customerId: customer?.id ?? null,
        items: cart.map((l) => ({ kind: l.kind, refId: l.id, qty: l.qty, discount: 0 })),
        discount: disc,
        pointsRedeemed: pts,
        method,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(`Nota ${res.data.code} lunas: ${formatRupiah(res.data.total)}${change ? `. Kembalian ${formatRupiah(change)}` : ""}`, {
        action: { label: "Cetak", onClick: () => router.push(`/admin/nota/${res.data.id}/cetak?format=80`) },
      });
      setCart([]);
      setCustomer(null);
      setDiscount("");
      setPoints("");
      setGiven("");
      router.refresh();
      searchRef.current?.focus();
    });
  }

  // Shortcut keyboard.
  const payRef = useRef(pay);
  useEffect(() => {
    payRef.current = pay;
  });
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const typing = e.target instanceof HTMLElement && ["INPUT", "TEXTAREA", "SELECT"].includes(e.target.tagName);
      if (e.key === "F2" || (e.key === "/" && !typing)) {
        e.preventDefault();
        searchRef.current?.focus();
      } else if (e.key === "F4") {
        e.preventDefault();
        custRef.current?.focus();
      } else if (e.key === "F8") {
        e.preventDefault();
        setMethod((m) => (m === "CASH" ? "TRANSFER" : m === "TRANSFER" ? "QRIS" : "CASH"));
      } else if (e.key === "F9") {
        e.preventDefault();
        givenRef.current?.focus();
      } else if (e.key === "F12" || (e.key === "Enter" && (e.ctrlKey || e.metaKey))) {
        e.preventDefault();
        payRef.current();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
      <div className="space-y-3">
        <div className="flex gap-2">
          <div className="relative flex-1">
            <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <Input
              ref={searchRef}
              autoFocus
              aria-label="Cari atau scan part/jasa"
              placeholder="Cari nama, SKU, atau scan barcode"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  const exact = items.find((i) => i.barcode === query.trim() || i.code.toLowerCase() === query.trim().toLowerCase());
                  if (exact) add(exact);
                  else if (matches[0]) add(matches[0]);
                } else if (e.key === "Escape") setQuery("");
              }}
              className="h-11 pl-9"
            />
            <Kbd className="absolute top-1/2 right-3 hidden -translate-y-1/2 sm:inline-flex">F2</Kbd>
          </div>
          <Button variant="outline" className="h-11" onClick={() => setScan(true)} aria-label="Scan dengan kamera">
            <ScanLineIcon aria-hidden /> <span className="hidden sm:inline">Kamera</span>
          </Button>
        </div>
        {matches.length > 0 ? (
          <ul className="divide-y rounded-md border bg-card" aria-label="Hasil pencarian">
            {matches.map((m) => (
              <li key={`${m.kind}:${m.id}`}>
                <button
                  type="button"
                  onClick={() => add(m)}
                  disabled={m.available === 0}
                  className="flex min-h-11 w-full items-center gap-3 px-3 py-2 text-left text-sm hover:bg-muted focus-visible:bg-muted focus-visible:outline-none disabled:opacity-50"
                >
                  {m.kind === "PART" ? (
                    <ProductThumb src={m.thumb} alt="" className="size-9" />
                  ) : (
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-sm border bg-muted text-[10px] font-medium text-muted-foreground uppercase">Jasa</span>
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate">{m.name}</span>
                    <span className="block text-[12px] text-muted-foreground">
                      {m.code}
                      {m.available !== null ? ` · stok ${m.available}` : ""}
                    </span>
                  </span>
                  <span className="tabular">{formatRupiah(m.price)}</span>
                </button>
              </li>
            ))}
          </ul>
        ) : null}

        <section aria-label="Keranjang" className="overflow-hidden rounded-md border bg-card">
          {cart.length === 0 ? (
            <div className="px-4 py-10 text-center text-sm text-muted-foreground">
              Keranjang kosong. Ketik nama part atau scan barcode, lalu tekan <Kbd>Enter</Kbd>.
            </div>
          ) : (
            <ul className="divide-y">
              {cart.map((l) => (
                <li key={`${l.kind}:${l.id}`} className="flex flex-wrap items-center gap-2 px-4 py-2.5">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm">{l.name}</p>
                    <p className="text-[12px] text-muted-foreground tabular">{formatRupiah(l.price)}</p>
                  </div>
                  <div className="flex items-center gap-1">
                    <Button variant="outline" size="icon" aria-label={`Kurangi ${l.name}`} onClick={() => setQty(l, l.qty - 1)}>
                      <MinusIcon aria-hidden />
                    </Button>
                    <Input aria-label={`Jumlah ${l.name}`} inputMode="numeric" value={l.qty} onChange={(e) => setQty(l, Number(e.target.value) || 1)} className="w-14 text-center tabular" />
                    <Button variant="outline" size="icon" aria-label={`Tambah ${l.name}`} onClick={() => setQty(l, l.qty + 1)}>
                      <PlusIcon aria-hidden />
                    </Button>
                  </div>
                  <span className="w-28 text-right text-sm font-medium tabular">{formatRupiah(l.qty * l.price)}</span>
                  <Button variant="ghost" size="icon" aria-label={`Hapus ${l.name}`} onClick={() => setQty(l, 0)}>
                    <Trash2Icon aria-hidden />
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <aside className="space-y-4 rounded-md border bg-card p-4 lg:sticky lg:top-4 lg:self-start" aria-label="Pembayaran">
        <div className="space-y-1.5">
          <Label htmlFor="cust">
            Pelanggan <span className="font-normal text-muted-foreground">(opsional, F4)</span>
          </Label>
          {customer ? (
            <div className="flex items-center gap-2 rounded-md border px-3 py-2 text-sm">
              <UserIcon className="size-4 text-muted-foreground" aria-hidden />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{customer.name}</span>
                <span className="block text-[12px] text-muted-foreground">
                  {formatPhone(customer.phone)} · {customer.points.toLocaleString("id-ID")} poin
                </span>
              </span>
              <Button variant="ghost" size="icon" aria-label="Lepas pelanggan" onClick={() => (setCustomer(null), setPoints(""))}>
                <XIcon aria-hidden />
              </Button>
            </div>
          ) : (
            <div className="relative">
              <Input
                id="cust"
                ref={custRef}
                placeholder="Nama atau nomor HP"
                value={custQuery}
                onChange={(e) => {
                  setCustQuery(e.target.value);
                  if (e.target.value.trim().length < 3) setCustHits([]);
                }}
              />
              {custHits.length > 0 ? (
                <ul className="absolute inset-x-0 top-full z-10 mt-1 divide-y rounded-md border bg-popover shadow-md">
                  {custHits.map((c) => (
                    <li key={c.id}>
                      <button
                        type="button"
                        className="w-full px-3 py-2 text-left text-sm hover:bg-muted"
                        onClick={() => {
                          setCustomer(c);
                          setCustQuery("");
                          setCustHits([]);
                        }}
                      >
                        {c.name} <span className="text-muted-foreground">· {formatPhone(c.phone)}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="disc">Diskon</Label>
            <Input id="disc" inputMode="numeric" placeholder="0" value={discount} onChange={(e) => setDiscount(e.target.value)} className="tabular" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pts">Tukar poin</Label>
            <Input id="pts" inputMode="numeric" placeholder="0" value={points} onChange={(e) => setPoints(e.target.value)} disabled={!customer || maxPts === 0} className="tabular" />
            {customer ? <p className="text-[12px] text-muted-foreground">Maks. {maxPts.toLocaleString("id-ID")}</p> : null}
          </div>
        </div>

        <div role="radiogroup" aria-label="Metode bayar (F8)" className="grid grid-cols-3 gap-2">
          {(Object.keys(PAYMENT_METHOD_LABEL) as PaymentMethod[]).map((m) => (
            <Button key={m} type="button" role="radio" aria-checked={method === m} variant={method === m ? "default" : "outline"} onClick={() => setMethod(m)}>
              {PAYMENT_METHOD_LABEL[m]}
            </Button>
          ))}
        </div>

        <dl className="space-y-1 border-t pt-3 text-sm">
          <div className="flex justify-between">
            <dt className="text-muted-foreground">Subtotal</dt>
            <dd className="tabular">{formatRupiah(subtotal)}</dd>
          </div>
          {totals.ok && totals.totals.pointsValue > 0 ? (
            <div className="flex justify-between">
              <dt className="text-muted-foreground">Poin</dt>
              <dd className="tabular">−{formatRupiah(totals.totals.pointsValue)}</dd>
            </div>
          ) : null}
          <div className="flex items-baseline justify-between pt-1">
            <dt className="font-medium">Total</dt>
            <dd className="text-2xl font-semibold tabular">{total !== null ? formatRupiah(total) : "–"}</dd>
          </div>
          {!totals.ok && cart.length > 0 ? <p className="text-[13px] text-destructive">{totals.reason}</p> : null}
        </dl>

        {method === "CASH" ? (
          <div className="space-y-1.5">
            <Label htmlFor="given">
              Uang diterima <span className="font-normal text-muted-foreground">(F9)</span>
            </Label>
            <Input id="given" ref={givenRef} inputMode="numeric" placeholder="0" value={given} onChange={(e) => setGiven(e.target.value)} className="h-11 text-lg tabular" />
            {given ? (
              <p className={cn("text-sm", change === null && "text-destructive")} aria-live="polite">
                {change === null ? "Uang kurang." : <>Kembalian <strong className="text-lg tabular">{formatRupiah(change)}</strong></>}
              </p>
            ) : null}
          </div>
        ) : null}

        <Button className="h-12 w-full text-base" disabled={pending || cart.length === 0 || !totals.ok} onClick={pay}>
          {pending ? <Spinner /> : null} Bayar {total !== null && cart.length > 0 ? formatRupiah(total) : ""}
          <Kbd className="ml-auto hidden bg-primary-foreground/20 text-primary-foreground sm:inline-flex">F12</Kbd>
        </Button>
        <p className="text-[12px] text-muted-foreground">
          <Kbd>F2</Kbd> cari · <Kbd>F4</Kbd> pelanggan · <Kbd>F8</Kbd> metode · <Kbd>F9</Kbd> uang · <Kbd>F12</Kbd> bayar
        </p>
      </aside>

      <Sheet open={scan} onOpenChange={setScan}>
        <SheetContent side="bottom" className={SCAN_SHEET_CLASS}>
          <SheetHeader>
            <SheetTitle>Scan Barcode Part</SheetTitle>
            <SheetDescription>Arahkan kamera ke barcode. Setiap kode yang terbaca langsung masuk keranjang.</SheetDescription>
          </SheetHeader>
          <div className="px-4 pb-6">{scan ? <CameraScanner onResult={byCode} /> : null}</div>
        </SheetContent>
      </Sheet>
    </div>
  );
}
