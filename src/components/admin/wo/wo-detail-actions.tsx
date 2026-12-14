"use client";

import { CopyIcon, ExternalLinkIcon, MessageCircleIcon, QrCodeIcon, UsersIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { usePollRefresh } from "@/hooks/use-poll-refresh";
import type { Role } from "@/lib/rbac";
import { cn } from "@/lib/utils";
import type { WaTemplateKey } from "@/modules/notify/templates";
import { addWoNote, assignMechanics, changeWoStatus, setPromisedAt } from "@/modules/workorder/actions";
import { WO_ACTION_LABEL, WO_STATUS_LABEL, nextStatuses, type WoStatus } from "@/modules/workorder/service";
import { WaSendDialog } from "../wa-send-dialog";

/** Polling ringan untuk halaman detail (15 detik). */
export function WoPoll({ workOrderId }: { workOrderId: string }) {
  usePollRefresh(`/api/poll/wo?id=${encodeURIComponent(workOrderId)}`, 15_000);
  return null;
}

export function WoStatusActions({
  workOrderId,
  code,
  status,
  role,
  assigned,
  large,
}: {
  workOrderId: string;
  code: string;
  status: WoStatus;
  role: Role;
  assigned: boolean;
  large?: boolean;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [reason, setReason] = useState("");
  // DONE ditutup lewat nota (Fase 3).
  const options = nextStatuses(status, role, assigned).filter((s) => s !== "DONE");
  const main = options.filter((s) => s !== "CANCELLED");

  function go(to: WoStatus, note = "") {
    startTransition(async () => {
      const res = await changeWoStatus({ workOrderId, to, note });
      if (!res.ok) toast.error(res.error);
      else {
        toast.success(`${code}: ${WO_STATUS_LABEL[to]}`);
        setConfirmCancel(false);
        router.refresh();
      }
    });
  }

  if (options.length === 0) return null;
  return (
    <div className={cn("flex flex-wrap gap-2", large && "grid grid-cols-1")}>
      {main.map((s, i) => (
        <Button key={s} variant={i === 0 ? "default" : "outline"} disabled={pending} onClick={() => go(s)} className={cn(large && "h-14 text-base")}>
          {pending ? <Spinner /> : null}
          {WO_ACTION_LABEL[s] ?? WO_STATUS_LABEL[s]}
        </Button>
      ))}
      {options.includes("CANCELLED") ? (
        <>
          <Button variant="ghost" className="text-destructive" disabled={pending} onClick={() => setConfirmCancel(true)}>
            Batalkan
          </Button>
          <Dialog open={confirmCancel} onOpenChange={setConfirmCancel}>
            <DialogContent className="sm:max-w-md">
              <DialogHeader>
                <DialogTitle>Batalkan {code}?</DialogTitle>
                <DialogDescription>Part yang sudah dipesan untuk WO ini dikembalikan ke stok.</DialogDescription>
              </DialogHeader>
              <Textarea aria-label="Alasan" placeholder="Alasan (mis. pelanggan batal)" value={reason} onChange={(e) => setReason(e.target.value)} rows={2} />
              <DialogFooter>
                <Button variant="outline" onClick={() => setConfirmCancel(false)}>
                  Kembali
                </Button>
                <Button variant="destructive" disabled={pending} onClick={() => go("CANCELLED", reason)}>
                  Batalkan WO
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </>
      ) : null}
    </div>
  );
}

const WA_TITLE: Partial<Record<WaTemplateKey, string>> = {
  vehicle_received: "WA mobil diterima",
  estimate_ready: "WA estimasi siap",
  ready_for_pickup: "WA siap diambil",
  payment_received: "WA pembayaran diterima",
  payment_rejected: "WA bukti ditolak",
};

export function WoShareActions({ workOrderId, token, waKeys }: { workOrderId: string; token: string; waKeys: WaTemplateKey[] }) {
  const router = useRouter();
  const [wa, setWa] = useState<WaTemplateKey | null>(null);
  async function copy() {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/s/${token}`);
      toast.success("Link lacak servis tersalin.");
    } catch {
      toast.error("Link gagal disalin.");
    }
  }
  return (
    <div className="flex flex-wrap gap-2">
      {waKeys.map((k) => (
        <Button key={k} variant="outline" size="sm" onClick={() => setWa(k)}>
          <MessageCircleIcon aria-hidden /> {WA_TITLE[k] ?? "Kirim WA"}
        </Button>
      ))}
      <Button variant="outline" size="sm" onClick={copy}>
        <CopyIcon aria-hidden /> Salin Link Pelanggan
      </Button>
      <Button variant="outline" size="sm" asChild>
        <a href={`/s/${token}`} target="_blank" rel="noopener noreferrer">
          <ExternalLinkIcon aria-hidden /> Halaman Pelanggan
        </a>
      </Button>
      <Button variant="outline" size="sm" asChild>
        <Link href={`/admin/wo/${workOrderId}/kartu`} target="_blank">
          <QrCodeIcon aria-hidden /> Kartu QR
        </Link>
      </Button>
      <WaSendDialog
        target={wa ? { templateKey: wa, entity: "workorder", entityId: workOrderId } : null}
        title={wa ? (WA_TITLE[wa] ?? "Kirim WA") : "Kirim WA"}
        open={wa !== null}
        onOpenChange={(o) => !o && setWa(null)}
        onSent={() => router.refresh()}
      />
    </div>
  );
}

export function MechanicEditor({ workOrderId, assigned, mechanics }: { workOrderId: string; assigned: Array<{ id: string; name: string }>; mechanics: Array<{ id: string; name: string }> }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<string[]>(assigned.map((m) => m.id));
  const [pending, startTransition] = useTransition();
  return (
    <>
      <Button
        variant="ghost"
        size="sm"
        onClick={() => {
          setSelected(assigned.map((m) => m.id));
          setOpen(true);
        }}
      >
        <UsersIcon aria-hidden /> Ubah
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Mekanik</DialogTitle>
            <DialogDescription>Mekanik yang ditugaskan bisa melihat dan mengerjakan WO ini.</DialogDescription>
          </DialogHeader>
          <div className="flex flex-wrap gap-2">
            {mechanics.map((m) => {
              const on = selected.includes(m.id);
              return (
                <button
                  key={m.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setSelected((s) => (on ? s.filter((x) => x !== m.id) : [...s, m.id]))}
                  className={cn("min-h-11 rounded-md border px-3 text-sm", on ? "border-primary bg-primary/10 font-medium text-primary" : "hover:bg-muted")}
                >
                  {m.name}
                </button>
              );
            })}
            {mechanics.length === 0 ? <p className="text-sm text-muted-foreground">Belum ada akun mekanik. Tambahkan di menu Tim.</p> : null}
          </div>
          <DialogFooter>
            <Button
              disabled={pending}
              onClick={() =>
                startTransition(async () => {
                  const res = await assignMechanics({ workOrderId, userIds: selected });
                  if (!res.ok) toast.error(res.error);
                  else {
                    toast.success("Mekanik diperbarui.");
                    setOpen(false);
                    router.refresh();
                  }
                })
              }
            >
              Simpan
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

export function PromisedEditor({ workOrderId, value }: { workOrderId: string; value: string }) {
  const router = useRouter();
  const [v, setV] = useState(value);
  const [pending, startTransition] = useTransition();
  return (
    <Input
      type="datetime-local"
      aria-label="Janji selesai"
      className="h-9 w-full max-w-60"
      value={v}
      disabled={pending}
      onChange={(e) => setV(e.target.value)}
      onBlur={() => {
        if (v === value) return;
        startTransition(async () => {
          const res = await setPromisedAt({ workOrderId, promisedAt: v });
          if (!res.ok) toast.error(res.error);
          else {
            toast.success("Janji selesai disimpan.");
            router.refresh();
          }
        });
      }}
    />
  );
}

export function NoteForm({ workOrderId, canPublic }: { workOrderId: string; canPublic: boolean }) {
  const router = useRouter();
  const [note, setNote] = useState("");
  const [isPublic, setIsPublic] = useState(false);
  const [pending, startTransition] = useTransition();
  return (
    <form
      className="space-y-2"
      onSubmit={(e) => {
        e.preventDefault();
        startTransition(async () => {
          const res = await addWoNote({ workOrderId, note, isPublic });
          if (!res.ok) toast.error(res.error);
          else {
            setNote("");
            setIsPublic(false);
            router.refresh();
          }
        });
      }}
    >
      <Textarea aria-label="Catatan baru" placeholder="Tulis catatan…" rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
      <div className="flex items-center justify-between gap-2">
        {canPublic ? (
          <label className="flex items-center gap-2 text-[13px] text-muted-foreground">
            <input type="checkbox" className="size-4 accent-primary" checked={isPublic} onChange={(e) => setIsPublic(e.target.checked)} />
            Tampilkan ke pelanggan
          </label>
        ) : (
          <span />
        )}
        <Button size="sm" type="submit" disabled={pending || note.trim().length === 0}>
          Simpan Catatan
        </Button>
      </div>
    </form>
  );
}
