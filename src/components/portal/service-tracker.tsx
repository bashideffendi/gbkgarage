"use client";

import { CheckIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Spinner } from "@/components/ui/spinner";
import { usePollRefresh } from "@/hooks/use-poll-refresh";
import { formatRupiah } from "@/lib/money";
import { cn } from "@/lib/utils";
import { respondEstimateByToken } from "@/modules/inspection/actions";
import { approvalSentence } from "@/modules/inspection/service";

/** Polling 30 detik, berhenti saat tab tidak terlihat (SPEC 7.3). */
export function TrackerPoll({ token }: { token: string }) {
  usePollRefresh(`/api/poll/s?t=${encodeURIComponent(token)}`, 30_000);
  return null;
}

/** Foto inspeksi: tap untuk memperbesar. */
export function PhotoStrip({ photos, label }: { photos: Array<{ full: string; thumb: string }>; label: string }) {
  const [open, setOpen] = useState<string | null>(null);
  if (photos.length === 0) return null;
  return (
    <>
      <div className="mt-2 flex flex-wrap gap-2">
        {photos.map((p, i) => (
          <button key={p.full} type="button" onClick={() => setOpen(p.full)} className="size-20 overflow-hidden rounded-md border" aria-label={`Perbesar foto ${i + 1} ${label}`}>
            {/* eslint-disable-next-line @next/next/no-img-element -- foto sudah dikompres di browser */}
            <img src={p.thumb} alt="" loading="lazy" className="size-full object-cover" />
          </button>
        ))}
      </div>
      <Dialog open={open !== null} onOpenChange={(o) => !o && setOpen(null)}>
        <DialogContent className="max-w-3xl p-2 sm:p-3">
          <DialogHeader className="sr-only">
            <DialogTitle>Foto {label}</DialogTitle>
            <DialogDescription>Foto hasil pemeriksaan.</DialogDescription>
          </DialogHeader>
          {/* eslint-disable-next-line @next/next/no-img-element -- foto sudah dikompres di browser */}
          {open ? <img src={open} alt={`Foto ${label}`} className="max-h-[80svh] w-full rounded-sm object-contain" /> : null}
        </DialogContent>
      </Dialog>
    </>
  );
}

type Item = { id: string; description: string; qty: number; unitPrice: number | null; priority: "URGENT" | "RECOMMENDED"; kind: "LABOR" | "PART" };

const GROUPS = [
  { key: "URGENT", label: "Segera ditangani", hint: "Sebaiknya dikerjakan sekarang demi keamanan." },
  { key: "RECOMMENDED", label: "Disarankan", hint: "Bisa sekarang atau di servis berikutnya." },
] as const;

/** Persetujuan estimasi: centang per item, total berubah, konfirmasi + nama (SPEC 7.3). */
export function EstimateApproval({ token, estimateId, items }: { token: string; estimateId: string; items: Item[] }) {
  const router = useRouter();
  const [checked, setChecked] = useState<string[]>(() => items.filter((i) => i.priority === "URGENT").map((i) => i.id));
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [name, setName] = useState("");
  const [website, setWebsite] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const total = useMemo(() => items.filter((i) => checked.includes(i.id)).reduce((s, i) => s + (i.unitPrice ?? 0) * i.qty, 0), [items, checked]);
  const toggle = (id: string) => setChecked((c) => (c.includes(id) ? c.filter((x) => x !== id) : [...c, id]));

  function submit() {
    setError(null);
    startTransition(async () => {
      const res = await respondEstimateByToken({ token, estimateId, approvedIds: checked, name, website });
      if (!res.ok) {
        setError(res.fieldErrors?.name?.[0] ?? res.error);
        return;
      }
      setConfirmOpen(false);
      toast.success(res.data.approvedCount > 0 ? "Terima kasih, persetujuanmu sudah kami terima." : "Jawabanmu sudah kami terima.");
      router.refresh();
    });
  }

  return (
    <div className="space-y-4">
      {GROUPS.map((g) => {
        const rows = items.filter((i) => i.priority === g.key);
        if (rows.length === 0) return null;
        return (
          <fieldset key={g.key} className="overflow-hidden rounded-md border bg-card">
            <legend className="sr-only">{g.label}</legend>
            <div className={cn("border-b px-4 py-2.5", g.key === "URGENT" ? "bg-urgent-subtle" : "bg-muted/50")}>
              <p className={cn("text-sm font-semibold", g.key === "URGENT" && "text-urgent")}>{g.label}</p>
              <p className="text-[12px] text-muted-foreground">{g.hint}</p>
            </div>
            <ul className="divide-y">
              {rows.map((i) => {
                const on = checked.includes(i.id);
                return (
                  <li key={i.id}>
                    <label className="flex min-h-14 cursor-pointer items-center gap-3 px-4 py-3">
                      <input type="checkbox" className="size-5 shrink-0 accent-primary" checked={on} onChange={() => toggle(i.id)} />
                      <span className="min-w-0 flex-1 text-sm">
                        {i.description}
                        <span className="block text-[12px] text-muted-foreground">
                          {i.kind === "PART" ? "Part" : "Jasa"}
                          {i.qty > 1 ? ` · ${i.qty} × ${formatRupiah(i.unitPrice ?? 0)}` : ""}
                        </span>
                      </span>
                      <span className={cn("shrink-0 text-sm tabular", !on && "text-muted-foreground line-through decoration-1")}>{formatRupiah((i.unitPrice ?? 0) * i.qty)}</span>
                    </label>
                  </li>
                );
              })}
            </ul>
          </fieldset>
        );
      })}

      <div className="sticky bottom-3 z-10 flex items-center justify-between gap-3 rounded-md border bg-card/95 px-4 py-3 shadow-lg backdrop-blur-sm">
        <div>
          <p className="text-[12px] text-muted-foreground">{checked.length} pekerjaan dipilih</p>
          <p className="text-lg font-semibold tabular" aria-live="polite">
            {formatRupiah(total)}
          </p>
        </div>
        <Button className="h-11" onClick={() => setConfirmOpen(true)}>
          <CheckIcon aria-hidden /> Kirim Jawaban
        </Button>
      </div>

      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{checked.length > 0 ? "Setujui pekerjaan?" : "Tolak semua?"}</DialogTitle>
            <DialogDescription>{approvalSentence(checked.length, formatRupiah(total))}</DialogDescription>
          </DialogHeader>
          <form
            id="approval-form"
            className="space-y-2"
            onSubmit={(e) => {
              e.preventDefault();
              submit();
            }}
          >
            <Label htmlFor="approver">Nama kamu</Label>
            <Input id="approver" autoComplete="name" className="h-11" value={name} onChange={(e) => setName(e.target.value)} aria-invalid={!!error} />
            <div aria-hidden className="absolute -left-[9999px] h-0 overflow-hidden">
              <label>
                Website
                <input tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} name="website" />
              </label>
            </div>
            {error ? (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            ) : null}
          </form>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmOpen(false)}>
              Kembali
            </Button>
            <Button type="submit" form="approval-form" disabled={pending}>
              {pending ? <Spinner /> : null}
              {checked.length > 0 ? "Ya, setujui" : "Ya, tolak semua"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
