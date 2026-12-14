"use client";

import { BanknoteIcon, FileTextIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { formatRupiah, parseRupiah } from "@/lib/money";
import type { CatalogPick } from "@/modules/catalog/queries";
import {
  addInvoiceItem,
  createInvoiceFromWo,
  issueInvoice,
  recordPayment,
  removeInvoiceItem,
  updateInvoiceHeader,
  updateInvoiceItem,
  voidInvoice,
} from "@/modules/invoice/actions";
import { cashChange, lineTotal, PAYMENT_METHOD_LABEL, type PaymentMethod } from "@/modules/invoice/service";
import { pickUpUnpaid, changeWoStatus } from "@/modules/workorder/actions";

type Result = { ok: true } | { ok: false; error: string };

function useAct() {
  const router = useRouter();
  const [pending, start] = useTransition();
  function act(fn: () => Promise<Result>, success?: string, after?: () => void) {
    start(async () => {
      const res = await fn();
      if (!res.ok) toast.error(res.error);
      else {
        if (success) toast.success(success);
        after?.();
        router.refresh();
      }
    });
  }
  return { pending, act, router };
}

/** Tombol "Buat nota" di detail WO: membuat draf dari item estimasi yang disetujui. */
export function CreateInvoiceButton({ workOrderId }: { workOrderId: string }) {
  const { pending, router } = useAct();
  const [busy, start] = useTransition();
  return (
    <Button
      disabled={pending || busy}
      onClick={() =>
        start(async () => {
          const res = await createInvoiceFromWo({ workOrderId });
          if (!res.ok) toast.error(res.error);
          else router.push(`/admin/nota/${res.data.id}`);
        })
      }
    >
      {busy ? <Spinner /> : <FileTextIcon aria-hidden />} Buat nota
    </Button>
  );
}

/** Penutupan WO: "Selesai, sudah diambil" (nota lunas) atau "Diambil, belum lunas" (piutang). */
export function FinishWoButtons({ workOrderId, paid, canUnpaid }: { workOrderId: string; paid: boolean; canUnpaid: boolean }) {
  const { pending, act } = useAct();
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  return (
    <div className="flex flex-wrap gap-2">
      {paid ? (
        <Button disabled={pending} onClick={() => act(() => changeWoStatus({ workOrderId, to: "DONE", note: "" }), "WO selesai. Mobil sudah diambil.")}>
          {pending ? <Spinner /> : null} Selesai, sudah diambil
        </Button>
      ) : null}
      {canUnpaid ? (
        <>
          <Button variant="outline" disabled={pending} onClick={() => setOpen(true)}>
            Diambil, belum lunas
          </Button>
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogContent className="sm:max-w-md">
              <DialogHeader>
                <DialogTitle>Mobil diambil sebelum lunas?</DialogTitle>
                <DialogDescription>WO ditutup dan sisa tagihan tercatat sebagai piutang. Pelanggan tetap bisa membayar lewat link servisnya.</DialogDescription>
              </DialogHeader>
              <Textarea aria-label="Catatan" placeholder="Mis. janji transfer besok sore" value={note} onChange={(e) => setNote(e.target.value)} rows={2} />
              <DialogFooter>
                <Button variant="outline" onClick={() => setOpen(false)}>
                  Kembali
                </Button>
                <Button disabled={pending} onClick={() => act(() => pickUpUnpaid({ workOrderId, note }), "WO ditutup. Sisa tagihan masuk piutang.", () => setOpen(false))}>
                  Tutup WO
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </>
      ) : null}
    </div>
  );
}

export type DraftItem = { id: string; kind: "LABOR" | "PART" | "SHIPPING"; description: string; qty: number; unitPrice: number; discount: number; unitCostSnapshot: number | null };

/** Baris draf: ubah jumlah/harga/diskon, simpan saat keluar dari kolom. */
export function DraftItemRow({ item }: { item: DraftItem }) {
  const { pending, act } = useAct();
  const [qty, setQty] = useState(String(item.qty));
  const [price, setPrice] = useState(String(item.unitPrice));
  const [disc, setDisc] = useState(String(item.discount));
  const dirty = Number(qty) !== item.qty || (parseRupiah(price) ?? -1) !== item.unitPrice || (parseRupiah(disc) ?? -1) !== item.discount;
  function save() {
    if (!dirty) return;
    act(() => updateInvoiceItem({ itemId: item.id, description: item.description, qty, unitPrice: price, discount: disc }));
  }
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 px-4 py-3 sm:grid-cols-[minmax(0,1fr)_64px_120px_110px_110px_auto]">
      <div className="col-span-2 min-w-0 sm:col-span-1">
        <p className="text-sm">{item.description}</p>
        <p className="text-[12px] text-muted-foreground">{item.kind === "PART" ? "Part" : item.kind === "SHIPPING" ? "Ongkir" : "Jasa"}</p>
      </div>
      <Input aria-label={`Jumlah ${item.description}`} inputMode="numeric" value={qty} onChange={(e) => setQty(e.target.value)} onBlur={save} className="tabular" />
      <Input aria-label={`Harga ${item.description}`} inputMode="numeric" value={price} onChange={(e) => setPrice(e.target.value)} onBlur={save} className="tabular" />
      <Input aria-label={`Diskon ${item.description}`} inputMode="numeric" value={disc} onChange={(e) => setDisc(e.target.value)} onBlur={save} className="tabular" placeholder="Diskon" />
      <span className="text-right text-sm font-medium tabular">{formatRupiah(lineTotal(item))}</span>
      <Button variant="ghost" size="icon" aria-label={`Hapus ${item.description}`} disabled={pending} onClick={() => act(() => removeInvoiceItem({ itemId: item.id }), "Item dihapus.")}>
        <Trash2Icon aria-hidden />
      </Button>
    </li>
  );
}

export function AddInvoiceItem({ invoiceId, picks }: { invoiceId: string; picks: CatalogPick[] }) {
  const { pending, act } = useAct();
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState<"LABOR" | "PART">("LABOR");
  const [qty, setQty] = useState("1");
  const [price, setPrice] = useState("");
  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (q.length < 2) return [];
    return picks.filter((p) => p.name.toLowerCase().includes(q) || p.hint.toLowerCase().includes(q)).slice(0, 6);
  }, [picks, query]);
  function add(pick?: CatalogPick) {
    const description = (pick?.name ?? query).trim();
    if (description.length < 2) return toast.error("Tulis nama jasa atau part.");
    act(
      () =>
        addInvoiceItem({
          invoiceId,
          kind: pick?.kind ?? kind,
          description,
          qty: Math.max(1, Number(qty) || 1),
          unitPrice: pick ? undefined : price || "0",
          serviceItemId: pick?.kind === "LABOR" ? pick.id : undefined,
          productId: pick?.kind === "PART" ? pick.id : undefined,
        }),
      "Item ditambahkan.",
      () => {
        setQuery("");
        setQty("1");
        setPrice("");
      },
    );
  }
  return (
    <div className="space-y-2 border-t px-4 py-3">
      <div className="grid grid-cols-[minmax(0,1fr)_64px] gap-2 sm:grid-cols-[100px_minmax(0,1fr)_64px_120px_auto]">
        <NativeSelect aria-label="Jenis" className="col-span-2 sm:col-span-1" value={kind} onChange={(e) => setKind(e.target.value as "LABOR" | "PART")}>
          <option value="LABOR">Jasa</option>
          <option value="PART">Part</option>
        </NativeSelect>
        <Input aria-label="Cari atau tulis item nota" placeholder="Cari katalog atau tulis bebas" value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), add())} />
        <Input aria-label="Jumlah item baru" inputMode="numeric" value={qty} onChange={(e) => setQty(e.target.value)} className="tabular" />
        <Input aria-label="Harga item baru" inputMode="numeric" placeholder="Harga" value={price} onChange={(e) => setPrice(e.target.value)} className="col-span-1 tabular" />
        <Button variant="outline" disabled={pending} onClick={() => add()}>
          <PlusIcon aria-hidden /> Tambah
        </Button>
      </div>
      {matches.length > 0 ? (
        <ul className="divide-y rounded-sm border" aria-label="Saran dari katalog">
          {matches.map((p) => (
            <li key={`${p.kind}:${p.id}`}>
              <button type="button" disabled={pending} onClick={() => add(p)} className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-muted focus-visible:bg-muted focus-visible:outline-none">
                <span className="text-[11px] font-medium text-muted-foreground uppercase">{p.kind === "PART" ? "Part" : "Jasa"}</span>
                <span className="min-w-0 flex-1 truncate">{p.name}</span>
                <span className="hidden text-[12px] text-muted-foreground sm:inline">{p.hint}</span>
                {p.price !== null ? <span className="tabular text-[13px]">{formatRupiah(p.price)}</span> : null}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

/** Diskon nota, tukar poin, catatan, lalu terbitkan. */
export function DraftFooter({
  invoiceId,
  discount,
  pointsRedeemed,
  pointBalance,
  note,
  hasCustomer,
  canIssue,
}: {
  invoiceId: string;
  discount: number;
  pointsRedeemed: number;
  pointBalance: number;
  note: string;
  hasCustomer: boolean;
  canIssue: boolean;
}) {
  const { pending, act } = useAct();
  const [disc, setDisc] = useState(String(discount));
  const [pts, setPts] = useState(String(pointsRedeemed));
  const [text, setText] = useState(note);
  const dirty = (parseRupiah(disc) ?? -1) !== discount || Number(pts) !== pointsRedeemed || text !== note;
  function save() {
    if (dirty) act(() => updateInvoiceHeader({ invoiceId, discount: disc, pointsRedeemed: pts, note: text }));
  }
  return (
    <div className="space-y-3 rounded-md border bg-card p-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="space-y-1.5">
          <Label htmlFor="inv-disc">Diskon nota</Label>
          <Input id="inv-disc" inputMode="numeric" value={disc} onChange={(e) => setDisc(e.target.value)} onBlur={save} className="tabular" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="inv-pts">Tukar poin</Label>
          <Input id="inv-pts" inputMode="numeric" value={pts} onChange={(e) => setPts(e.target.value)} onBlur={save} disabled={!hasCustomer || pointBalance <= 0} className="tabular" />
          <p className="text-[12px] text-muted-foreground">{hasCustomer ? `Saldo ${pointBalance.toLocaleString("id-ID")} poin` : "Tanpa pelanggan"}</p>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="inv-note">Catatan di nota</Label>
          <Input id="inv-note" value={text} onChange={(e) => setText(e.target.value)} onBlur={save} />
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-end gap-2">
        <p className="mr-auto text-[13px] text-muted-foreground">Setelah terbit, item tidak bisa diubah. Stok part dikurangi saat nota terbit.</p>
        <Button disabled={pending || !canIssue || dirty} onClick={() => act(() => issueInvoice({ invoiceId }), "Nota terbit.")}>
          {pending ? <Spinner /> : null} Terbitkan nota
        </Button>
      </div>
    </div>
  );
}

export type AccountOption = { id: string; name: string; kind: "CASH" | "BANK" };

/** Catat pembayaran di tempat: tunai (dengan kembalian), transfer, atau QRIS. */
export function RecordPaymentButton({ invoiceId, remaining, accounts }: { invoiceId: string; remaining: number; accounts: AccountOption[] }) {
  const { pending, act } = useAct();
  const [open, setOpen] = useState(false);
  const [method, setMethod] = useState<PaymentMethod>("CASH");
  const [amount, setAmount] = useState(String(remaining));
  const [given, setGiven] = useState("");
  const pool = accounts.filter((a) => (method === "CASH" ? a.kind === "CASH" : a.kind === "BANK"));
  const [accountId, setAccountId] = useState<string>("");
  const amt = parseRupiah(amount) ?? 0;
  const change = method === "CASH" && given ? cashChange(parseRupiah(given) ?? 0, amt) : null;
  return (
    <>
      <Button onClick={() => (setAmount(String(remaining)), setOpen(true))}>
        <BanknoteIcon aria-hidden /> Catat pembayaran
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Catat pembayaran</DialogTitle>
            <DialogDescription>Sisa tagihan {formatRupiah(remaining)}.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div role="radiogroup" aria-label="Metode bayar" className="grid grid-cols-3 gap-2">
              {(Object.keys(PAYMENT_METHOD_LABEL) as PaymentMethod[]).map((m) => (
                <Button key={m} type="button" role="radio" aria-checked={method === m} variant={method === m ? "default" : "outline"} onClick={() => (setMethod(m), setAccountId(""))}>
                  {PAYMENT_METHOD_LABEL[m]}
                </Button>
              ))}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pay-amount">Jumlah</Label>
              <Input id="pay-amount" inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value)} className="tabular" />
            </div>
            {method === "CASH" ? (
              <div className="space-y-1.5">
                <Label htmlFor="pay-given">Uang diterima</Label>
                <Input id="pay-given" inputMode="numeric" value={given} onChange={(e) => setGiven(e.target.value)} className="tabular" placeholder="Opsional" />
                {given ? (
                  <p className="text-sm" aria-live="polite">
                    {change === null ? <span className="text-destructive">Uang kurang dari jumlah bayar.</span> : <>Kembalian <strong className="tabular">{formatRupiah(change)}</strong></>}
                  </p>
                ) : null}
              </div>
            ) : null}
            {pool.length > 1 ? (
              <div className="space-y-1.5">
                <Label htmlFor="pay-account">Masuk ke akun</Label>
                <NativeSelect id="pay-account" value={accountId} onChange={(e) => setAccountId(e.target.value)}>
                  <option value="">Otomatis ({pool[0]?.name})</option>
                  {pool.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </NativeSelect>
              </div>
            ) : null}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Batal
            </Button>
            <Button
              disabled={pending || amt <= 0}
              onClick={() => act(() => recordPayment({ invoiceId, method, amount, accountId: accountId || undefined }), "Pembayaran dicatat.", () => (setOpen(false), setGiven("")))}
            >
              {pending ? <Spinner /> : null} Simpan {formatRupiah(amt)}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

/** Void nota (OWNER). */
export function VoidInvoiceButton({ invoiceId, code, issued, hasParts }: { invoiceId: string; code: string; issued: boolean; hasParts: boolean }) {
  const { pending, act } = useAct();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [returnStock, setReturnStock] = useState(true);
  return (
    <>
      <Button variant="ghost" className="text-destructive" onClick={() => setOpen(true)}>
        {issued ? "Batalkan nota" : "Buang draf"}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Batalkan {code}?</DialogTitle>
            <DialogDescription>
              {issued ? "Pembayaran yang sudah diterima dicatat sebagai pengembalian dana, dan poin dari nota ini dibatalkan." : "Draf ini tidak akan dipakai lagi."}
            </DialogDescription>
          </DialogHeader>
          <Textarea aria-label="Alasan pembatalan" placeholder="Alasan (wajib)" value={reason} onChange={(e) => setReason(e.target.value)} rows={2} />
          {issued && hasParts ? (
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={returnStock} onChange={(e) => setReturnStock(e.target.checked)} className="size-4" />
              Kembalikan part ke stok
            </label>
          ) : null}
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Kembali
            </Button>
            <Button variant="destructive" disabled={pending} onClick={() => act(() => voidInvoice({ invoiceId, reason, returnStock: issued && hasParts && returnStock }), "Nota dibatalkan.", () => setOpen(false))}>
              Batalkan
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
