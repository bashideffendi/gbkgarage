"use client";

import { CheckIcon, CopyIcon, MessageCircleIcon, TriangleAlertIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { logWaSent, prepareWa, type WaDraft } from "@/modules/notify/wa-actions";
import type { WaTemplateKey } from "@/modules/notify/templates";

export type WaTarget = { templateKey: WaTemplateKey; entity: "booking" | "workorder" | "order" | "reminder" | "customer" | "campaign"; entityId: string };
type Target = WaTarget;

/**
 * Pratinjau pesan WA lalu tim yang menekan kirim (SPEC 0, prinsip 2). Setiap kirim/salin dicatat di WaLog.
 * Mode uji coba (WA_DRY_RUN): wa.me tidak dibuka, hanya salin teks (SPEC 12.1).
 */
export function WaSendDialog({
  target,
  title,
  open,
  onOpenChange,
  onSent,
}: {
  target: Target | null;
  title: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSent?: () => void;
}) {
  const [loaded, setLoaded] = useState<{ key: string; draft: WaDraft | null; error: string | null } | null>(null);
  const [logging, setLogging] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const key = open && target ? `${target.entity}:${target.entityId}:${target.templateKey}` : null;
  const current = loaded && loaded.key === key ? loaded : null;
  const draft = current?.draft ?? null;
  const error = current?.error ?? null;
  const copied = copiedKey !== null && copiedKey === key;

  useEffect(() => {
    if (!key || !target) return;
    let cancelled = false;
    prepareWa(target).then((result) => {
      if (cancelled) return;
      setLoaded(result.ok ? { key, draft: result.data, error: null } : { key, draft: null, error: result.error });
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- dimuat ulang hanya saat target berubah
  }, [key]);

  async function markSent(): Promise<boolean> {
    if (!target) return false;
    setLogging(true);
    const result = await logWaSent(target);
    setLogging(false);
    if (!result.ok) {
      toast.error(result.error);
      return false;
    }
    onSent?.();
    return true;
  }

  async function copyText() {
    if (!draft) return;
    try {
      await navigator.clipboard.writeText(draft.text);
      setCopiedKey(key);
    } catch {
      toast.error("Teks gagal disalin. Pilih teksnya lalu salin manual.");
    }
  }

  async function openWa() {
    if (!draft?.link) return;
    // Buka tab dulu (masih di dalam klik pengguna), lalu catat.
    window.open(draft.link, "_blank", "noopener,noreferrer");
    if (await markSent()) {
      toast.success("Pesan WA dicatat terkirim.");
      onOpenChange(false);
    }
  }

  async function confirmDryRun() {
    if (await markSent()) {
      toast.success("Dicatat terkirim (mode uji coba).");
      onOpenChange(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            {draft ? (
              <>
                Ke {draft.customerName} · <span className="tabular">{draft.phone}</span>
              </>
            ) : (
              "Menyiapkan pesan…"
            )}
          </DialogDescription>
        </DialogHeader>

        {error ? (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        ) : !draft ? (
          <div className="space-y-2" aria-busy="true">
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-11/12" />
            <Skeleton className="h-4 w-3/4" />
          </div>
        ) : (
          <div className="space-y-3">
            <p className="rounded-md border bg-muted/50 px-3.5 py-3 text-sm leading-relaxed whitespace-pre-line select-all">{draft.text}</p>
            {draft.optOut ? (
              <Note>Pelanggan ini minta tidak dikirimi pengingat. Kirim hanya kalau memang perlu untuk jadwalnya.</Note>
            ) : null}
            {draft.missing.length > 0 ? <Note>Ada isian yang kosong: {draft.missing.join(", ")}. Periksa teks sebelum dikirim.</Note> : null}
            {draft.dryRun ? (
              <Note>Mode uji coba: WhatsApp tidak dibuka. Salin teks kalau perlu, lalu tandai terkirim.</Note>
            ) : null}
            {draft.sentBefore > 0 ? (
              <p className="text-[13px] text-muted-foreground">Pesan ini sudah pernah dicatat terkirim {draft.sentBefore}×.</p>
            ) : null}
          </div>
        )}

        <DialogFooter className="gap-2 sm:gap-2">
          <Button variant="outline" onClick={copyText} disabled={!draft}>
            {copied ? <CheckIcon aria-hidden /> : <CopyIcon aria-hidden />}
            {copied ? "Tersalin" : "Salin teks"}
          </Button>
          {draft?.dryRun ? (
            <Button onClick={confirmDryRun} disabled={logging}>
              {logging ? <Spinner /> : <CheckIcon aria-hidden />}
              Tandai terkirim
            </Button>
          ) : (
            <Button onClick={openWa} disabled={!draft?.link || logging}>
              {logging ? <Spinner /> : <MessageCircleIcon aria-hidden />}
              Buka WhatsApp
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Note({ children }: { children: React.ReactNode }) {
  return (
    <p className="flex items-start gap-2 rounded-sm bg-attention-subtle px-3 py-2 text-[13px] text-attention">
      <TriangleAlertIcon className="mt-0.5 size-3.5 shrink-0" aria-hidden />
      <span>{children}</span>
    </p>
  );
}
