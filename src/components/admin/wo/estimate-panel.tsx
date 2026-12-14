"use client";

import { PhoneIcon, PlusIcon, SendIcon, Trash2Icon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { StatusChip } from "@/components/ui/status-chip";
import { Textarea } from "@/components/ui/textarea";
import { formatDateTime } from "@/lib/date";
import { formatRupiah } from "@/lib/money";
import { cn } from "@/lib/utils";
import type { CatalogPick } from "@/modules/catalog/queries";
import { proposeEstimateItem, recordVerbalResponse, removeEstimateItem, sendEstimate, updateEstimateItem } from "@/modules/inspection/actions";

export type EstimateItemView = {
  id: string;
  kind: "LABOR" | "PART";
  description: string;
  qty: number;
  unitPrice: number | null;
  priority: "URGENT" | "RECOMMENDED";
  decision: "PENDING" | "APPROVED" | "DECLINED";
  proposedById: string | null;
};
export type EstimateView = {
  id: string;
  round: number;
  status: "DRAFT" | "SENT" | "RESPONDED";
  sentAt: string | null;
  respondedAt: string | null;
  respondedVia: "PORTAL" | "PHONE" | "IN_PERSON" | null;
  responderName: string | null;
  items: EstimateItemView[];
  totals: { total: number; approved: number } | null;
};

const DECISION = {
  PENDING: { tone: "neutral", label: "Menunggu" },
  APPROVED: { tone: "ok", label: "Disetujui" },
  DECLINED: { tone: "neutral", label: "Ditolak" },
} as const;
const VIA = { PORTAL: "lewat link", PHONE: "lewat telepon", IN_PERSON: "langsung" } as const;

export function EstimatePanel({
  workOrderId,
  estimates,
  picks,
  canPrice,
  canPropose,
  userId,
  closed,
}: {
  workOrderId: string;
  estimates: EstimateView[];
  picks: CatalogPick[];
  canPrice: boolean;
  canPropose: boolean;
  userId: string;
  closed: boolean;
}) {
  const draft = estimates.find((e) => e.status === "DRAFT") ?? null;
  const done = estimates.filter((e) => e.status !== "DRAFT");

  return (
    <div className="space-y-4">
      {done.map((e) => (
        <RoundCard key={e.id} estimate={e} canPrice={canPrice} />
      ))}
      {draft ? <DraftCard estimate={draft} canPrice={canPrice} userId={userId} workOrderId={workOrderId} /> : null}
      {canPropose && !closed ? <AddItemForm workOrderId={workOrderId} picks={picks} canPrice={canPrice} hasDraft={!!draft} hasRounds={done.length > 0} /> : null}
      {estimates.length === 0 && (!canPropose || closed) ? <p className="text-sm text-muted-foreground">Belum ada estimasi.</p> : null}
    </div>
  );
}

function RoundCard({ estimate, canPrice }: { estimate: EstimateView; canPrice: boolean }) {
  const [respondOpen, setRespondOpen] = useState(false);
  return (
    <section aria-label={`Estimasi ronde ${estimate.round}`} className="overflow-hidden rounded-md border bg-card">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2">
        <h3 className="text-sm font-semibold">Ronde {estimate.round}</h3>
        <span className="text-[13px] text-muted-foreground">
          {estimate.status === "SENT"
            ? `Dikirim ${estimate.sentAt ? formatDateTime(new Date(estimate.sentAt)) : ""}, menunggu jawaban`
            : `Dijawab ${estimate.respondedVia ? VIA[estimate.respondedVia] : ""}${estimate.responderName ? ` oleh ${estimate.responderName}` : ""}${estimate.respondedAt ? `, ${formatDateTime(new Date(estimate.respondedAt))}` : ""}`}
        </span>
      </header>
      <ItemsTable items={estimate.items} canPrice={canPrice} showDecision />
      {canPrice && estimate.totals ? (
        <footer className="flex flex-wrap items-center justify-between gap-2 border-t px-4 py-2 text-sm">
          <span>
            Disetujui <strong className="tabular">{formatRupiah(estimate.totals.approved)}</strong>
            <span className="text-muted-foreground"> dari {formatRupiah(estimate.totals.total)}</span>
          </span>
          {estimate.status === "SENT" ? (
            <Button size="sm" variant="outline" onClick={() => setRespondOpen(true)}>
              <PhoneIcon aria-hidden /> Catat Jawaban Lisan
            </Button>
          ) : null}
        </footer>
      ) : null}
      {estimate.status === "SENT" ? <VerbalDialog estimate={estimate} open={respondOpen} onOpenChange={setRespondOpen} /> : null}
    </section>
  );
}

function ItemsTable({ items, canPrice, showDecision }: { items: EstimateItemView[]; canPrice: boolean; showDecision?: boolean }) {
  return (
    <ul className="divide-y">
      {items.map((i) => (
        <li key={i.id} className="flex items-start gap-3 px-4 py-2.5 text-sm">
          <div className="min-w-0 flex-1">
            <p className="font-medium">{i.description}</p>
            <p className="text-[12px] text-muted-foreground">
              {i.kind === "PART" ? "Part" : "Jasa"} · {i.qty}× {i.priority === "URGENT" ? "· Segera" : "· Disarankan"}
            </p>
          </div>
          {canPrice ? <span className="tabular shrink-0">{i.unitPrice === null ? "–" : formatRupiah(i.unitPrice * i.qty)}</span> : null}
          {showDecision ? <StatusChip tone={DECISION[i.decision].tone}>{DECISION[i.decision].label}</StatusChip> : null}
        </li>
      ))}
    </ul>
  );
}

function DraftCard({ estimate, canPrice, userId, workOrderId }: { estimate: EstimateView; canPrice: boolean; userId: string; workOrderId: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const unpriced = estimate.items.some((i) => i.unitPrice === null);
  const total = estimate.items.reduce((s, i) => s + (i.unitPrice ?? 0) * i.qty, 0);

  return (
    <section aria-label={`Draf estimasi ronde ${estimate.round}`} className="overflow-hidden rounded-md border border-dashed bg-card">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2">
        <h3 className="text-sm font-semibold">Draf Ronde {estimate.round}</h3>
        <span className="text-[13px] text-muted-foreground">Belum dikirim ke pelanggan</span>
      </header>
      {estimate.items.length === 0 ? (
        <p className="px-4 py-4 text-sm text-muted-foreground">Belum ada item. Tambahkan pekerjaan atau part di bawah.</p>
      ) : (
        <ul className="divide-y">
          {estimate.items.map((item) =>
            canPrice ? (
              <DraftRow key={`${item.id}:${item.unitPrice}:${item.qty}`} item={item} />
            ) : (
              <li key={item.id} className="flex items-center gap-3 px-4 py-2.5 text-sm">
                <span className="min-w-0 flex-1">{item.description}</span>
                <span className="text-[12px] text-muted-foreground">{item.qty}×</span>
                {item.proposedById === userId ? <RemoveButton itemId={item.id} /> : null}
              </li>
            ),
          )}
        </ul>
      )}
      {canPrice ? (
        <footer className="flex flex-wrap items-center justify-between gap-3 border-t px-4 py-3">
          <span className="text-sm">
            Total <strong className="tabular">{formatRupiah(total)}</strong>
            {unpriced ? <span className="ml-2 text-[13px] text-attention">Ada item belum berharga</span> : null}
          </span>
          <Button
            disabled={pending || estimate.items.length === 0 || unpriced}
            onClick={() =>
              startTransition(async () => {
                const res = await sendEstimate({ workOrderId });
                if (!res.ok) toast.error(res.error);
                else {
                  toast.success(`Estimasi ronde ${res.data.round} dikirim. Kabari pelanggan lewat WA.`);
                  router.refresh();
                }
              })
            }
          >
            <SendIcon aria-hidden /> Kirim estimasi
          </Button>
        </footer>
      ) : null}
    </section>
  );
}

function DraftRow({ item }: { item: EstimateItemView }) {
  const router = useRouter();
  const [description, setDescription] = useState(item.description);
  const [qty, setQty] = useState(String(item.qty));
  const [price, setPrice] = useState(item.unitPrice === null ? "" : String(item.unitPrice));
  const [priority, setPriority] = useState(item.priority);
  const [pending, startTransition] = useTransition();

  function save(next?: Partial<{ priority: "URGENT" | "RECOMMENDED" }>) {
    const unitPrice = Number(price.replace(/\D/g, ""));
    const q = Number(qty);
    if (price.trim() === "" || !Number.isFinite(unitPrice) || !Number.isInteger(q) || q < 1) return;
    startTransition(async () => {
      const res = await updateEstimateItem({ itemId: item.id, description, qty: q, unitPrice, priority: next?.priority ?? priority });
      if (!res.ok) toast.error(res.error);
      else router.refresh();
    });
  }

  return (
    <li className={cn("grid grid-cols-[minmax(0,1fr)_56px_112px_auto] items-center gap-2 px-4 py-2", pending && "opacity-70")}>
      <div className="col-span-4 flex items-center gap-2 sm:col-span-1">
        <Input aria-label="Nama item" value={description} onChange={(e) => setDescription(e.target.value)} onBlur={() => save()} />
        <NativeSelect
          aria-label="Prioritas"
          className="w-28 shrink-0"
          value={priority}
          onChange={(e) => {
            const p = e.target.value as "URGENT" | "RECOMMENDED";
            setPriority(p);
            save({ priority: p });
          }}
        >
          <option value="URGENT">Segera</option>
          <option value="RECOMMENDED">Disarankan</option>
        </NativeSelect>
      </div>
      <Input aria-label="Jumlah" inputMode="numeric" className="tabular" value={qty} onChange={(e) => setQty(e.target.value)} onBlur={() => save()} />
      <Input
        aria-label="Harga satuan"
        inputMode="numeric"
        placeholder="Harga"
        className={cn("tabular", item.unitPrice === null && "border-attention")}
        value={price}
        onChange={(e) => setPrice(e.target.value)}
        onBlur={() => save()}
      />
      <RemoveButton itemId={item.id} />
    </li>
  );
}

function RemoveButton({ itemId }: { itemId: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <Button
      variant="ghost"
      size="icon"
      aria-label="Hapus item"
      disabled={pending}
      onClick={() =>
        startTransition(async () => {
          const res = await removeEstimateItem({ itemId });
          if (!res.ok) toast.error(res.error);
          else router.refresh();
        })
      }
    >
      <Trash2Icon />
    </Button>
  );
}

function AddItemForm({ workOrderId, picks, canPrice, hasDraft, hasRounds }: { workOrderId: string; picks: CatalogPick[]; canPrice: boolean; hasDraft: boolean; hasRounds: boolean }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState<"LABOR" | "PART">("LABOR");
  const [qty, setQty] = useState("1");
  const [priority, setPriority] = useState<"URGENT" | "RECOMMENDED">("RECOMMENDED");
  const [pending, startTransition] = useTransition();
  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (q.length < 2) return [];
    return picks.filter((p) => p.name.toLowerCase().includes(q) || p.hint.toLowerCase().includes(q)).slice(0, 6);
  }, [picks, query]);

  function add(pick?: CatalogPick) {
    const description = (pick?.name ?? query).trim();
    if (description.length < 2) {
      toast.error("Tulis nama pekerjaan atau part.");
      return;
    }
    startTransition(async () => {
      const res = await proposeEstimateItem({
        workOrderId,
        kind: pick?.kind ?? kind,
        description,
        qty: Math.max(1, Number(qty) || 1),
        priority,
        serviceItemId: pick?.kind === "LABOR" ? pick.id : undefined,
        productId: pick?.kind === "PART" ? pick.id : undefined,
      });
      if (!res.ok) toast.error(res.error);
      else {
        setQuery("");
        setQty("1");
        toast.success(canPrice ? "Item ditambahkan ke draf." : "Usulan dikirim ke admin.");
        router.refresh();
      }
    });
  }

  return (
    <div className="rounded-md border bg-card p-4">
      <p className="text-sm font-medium">{hasDraft ? "Tambah item" : hasRounds ? "Pekerjaan tambahan (ronde baru)" : "Mulai estimasi"}</p>
      <p className="text-[13px] text-muted-foreground">
        {canPrice ? "Cari dari katalog jasa/part, atau tulis bebas lalu isi harganya." : "Usulan tanpa harga. Admin yang melengkapi harga dan mengirim ke pelanggan."}
      </p>
      <div className="mt-3 grid grid-cols-[minmax(0,1fr)_64px] gap-2 sm:grid-cols-[110px_minmax(0,1fr)_64px_130px_auto]">
        <NativeSelect aria-label="Jenis" className="col-span-2 sm:col-span-1" value={kind} onChange={(e) => setKind(e.target.value as "LABOR" | "PART")}>
          <option value="LABOR">Jasa</option>
          <option value="PART">Part</option>
        </NativeSelect>
        <Input aria-label="Cari atau tulis item" placeholder="Mis. ganti kampas rem" value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), add())} />
        <Input aria-label="Jumlah" inputMode="numeric" value={qty} onChange={(e) => setQty(e.target.value)} className="tabular" />
        <NativeSelect aria-label="Prioritas" className="col-span-2 sm:col-span-1" value={priority} onChange={(e) => setPriority(e.target.value as "URGENT" | "RECOMMENDED")}>
          <option value="RECOMMENDED">Disarankan</option>
          <option value="URGENT">Segera</option>
        </NativeSelect>
        <Button variant="outline" className="col-span-2 sm:col-span-1" disabled={pending} onClick={() => add()}>
          <PlusIcon aria-hidden /> Tambah
        </Button>
      </div>
      {matches.length > 0 ? (
        <ul className="mt-2 divide-y rounded-sm border" aria-label="Saran dari katalog">
          {matches.map((p) => (
            <li key={`${p.kind}:${p.id}`}>
              <button type="button" disabled={pending} onClick={() => add(p)} className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-muted focus-visible:bg-muted focus-visible:outline-none">
                <span className="text-[11px] font-medium text-muted-foreground uppercase">{p.kind === "PART" ? "Part" : "Jasa"}</span>
                <span className="min-w-0 flex-1 truncate">{p.name}</span>
                <span className="text-[12px] text-muted-foreground">{p.hint}</span>
                {p.price !== null ? <span className="tabular text-[13px]">{formatRupiah(p.price)}</span> : null}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function VerbalDialog({ estimate, open, onOpenChange }: { estimate: EstimateView; open: boolean; onOpenChange: (o: boolean) => void }) {
  const router = useRouter();
  const [approved, setApproved] = useState<string[]>([]);
  const [via, setVia] = useState<"PHONE" | "IN_PERSON">("PHONE");
  const [note, setNote] = useState("");
  const [pending, startTransition] = useTransition();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Catat Jawaban Pelanggan</DialogTitle>
          <DialogDescription>Centang pekerjaan yang disetujui. Yang tidak dicentang tercatat ditolak.</DialogDescription>
        </DialogHeader>
        <ul className="divide-y rounded-sm border">
          {estimate.items.map((i) => (
            <li key={i.id}>
              <label className="flex cursor-pointer items-center gap-3 px-3 py-2 text-sm">
                <input
                  type="checkbox"
                  className="size-4 accent-primary"
                  checked={approved.includes(i.id)}
                  onChange={() => setApproved((a) => (a.includes(i.id) ? a.filter((x) => x !== i.id) : [...a, i.id]))}
                />
                <span className="min-w-0 flex-1">{i.description}</span>
                <span className="tabular">{formatRupiah((i.unitPrice ?? 0) * i.qty)}</span>
              </label>
            </li>
          ))}
        </ul>
        <NativeSelect aria-label="Cara menjawab" value={via} onChange={(e) => setVia(e.target.value as "PHONE" | "IN_PERSON")}>
          <option value="PHONE">Lewat telepon/WA</option>
          <option value="IN_PERSON">Langsung di bengkel</option>
        </NativeSelect>
        <Textarea aria-label="Catatan" placeholder="Catatan (opsional)" rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Batal
          </Button>
          <Button
            disabled={pending}
            onClick={() =>
              startTransition(async () => {
                const res = await recordVerbalResponse({ estimateId: estimate.id, approvedIds: approved, via, note });
                if (!res.ok) toast.error(res.error);
                else {
                  toast.success(`${res.data.approvedCount} pekerjaan disetujui.`);
                  if (res.data.shortages.length > 0) toast.warning(`Stok kurang: ${res.data.shortages.join(", ")}`);
                  onOpenChange(false);
                  router.refresh();
                }
              })
            }
          >
            Simpan jawaban
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
