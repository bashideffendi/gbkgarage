"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";

const QUICK_REASONS = ["Permintaan pelanggan", "Bengkel penuh", "Bengkel tutup mendadak"];

export function CancelDialog({
  code,
  open,
  onOpenChange,
  onConfirm,
}: {
  code: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: (reason: string) => Promise<boolean>;
}) {
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (reason.trim().length < 3) {
      setError("Tulis alasan singkat.");
      return;
    }
    setPending(true);
    const ok = await onConfirm(reason.trim());
    setPending(false);
    if (ok) {
      setReason("");
      setError(null);
      onOpenChange(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <form onSubmit={submit} className="space-y-4">
          <DialogHeader>
            <DialogTitle>Batalkan Booking {code}?</DialogTitle>
            <DialogDescription>Slotnya dilepas. Alasan ikut tampil di halaman booking pelanggan.</DialogDescription>
          </DialogHeader>
          <Field data-invalid={!!error}>
            <FieldLabel htmlFor={`alasan-${code}`}>Alasan</FieldLabel>
            <Textarea id={`alasan-${code}`} rows={2} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={200} aria-invalid={!!error} />
            <div className="flex flex-wrap gap-1.5">
              {QUICK_REASONS.map((r) => (
                <Button key={r} type="button" size="xs" variant="outline" onClick={() => setReason(r)}>
                  {r}
                </Button>
              ))}
            </div>
            {error ? <FieldError>{error}</FieldError> : null}
          </Field>
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline">
                Tidak Jadi
              </Button>
            </DialogClose>
            <Button type="submit" variant="destructive" disabled={pending}>
              {pending ? <Spinner /> : null}
              Batalkan Booking
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
