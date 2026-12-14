"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import type { ActionResult } from "@/lib/action";
import { formatRupiah } from "@/lib/money";

type Errors = Record<string, string | undefined>;

// Pola aksi bersama: jalankan server action → toast → refresh. Dipakai CRM dan SDM.

export function useAction() {
  const router = useRouter();
  const [pending, start] = useTransition();
  function run<T>(call: () => Promise<ActionResult<T>>, success: string | ((d: T) => string), after?: (d: T) => void) {
    start(async () => {
      const res = await call();
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(typeof success === "function" ? success(res.data) : success);
      after?.(res.data);
      router.refresh();
    });
  }
  return { pending, run };
}

export function ConfirmButton({
  label,
  icon,
  title,
  description,
  confirmLabel,
  destructive,
  onConfirm,
  pending,
}: {
  label: string;
  icon: React.ReactNode;
  title: string;
  description: string;
  confirmLabel: string;
  destructive?: boolean;
  onConfirm: (close: () => void) => void;
  pending: boolean;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="ghost" size="sm" onClick={() => setOpen(true)} className={destructive ? "text-urgent hover:text-urgent" : undefined}>
        {icon} {label}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>{description}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Batal
            </Button>
            <Button variant={destructive ? "destructive" : "default"} disabled={pending} onClick={() => onConfirm(() => setOpen(false))}>
              {pending ? <Spinner /> : null}
              {confirmLabel}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

export function useSubmit(onDone: () => void) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [errors, setErrors] = useState<Errors>({});
  function run<T>(call: () => Promise<ActionResult<T>>, success: string | ((r: T) => string)) {
    start(async () => {
      const res = await call();
      if (!res.ok) {
        setErrors(Object.fromEntries(Object.entries(res.fieldErrors ?? {}).map(([k, v]) => [k, v?.[0]])));
        toast.error(res.error);
        return;
      }
      setErrors({});
      toast.success(typeof success === "function" ? success(res.data) : success);
      onDone();
      router.refresh();
    });
  }
  return { pending, errors, run };
}

export function Err({ msg }: { msg?: string }) {
  return <FieldError errors={msg ? [{ message: msg }] : []} />;
}

export function MoneyField({ id, label, value, onChange, error, description }: { id: string; label: string; value: string; onChange: (v: string) => void; error?: string; description?: string }) {
  const n = Number(value.replace(/[^\d]/g, "") || "0");
  return (
    <Field data-invalid={!!error}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Input id={id} inputMode="numeric" autoComplete="off" value={value} onChange={(e) => onChange(e.target.value)} placeholder="0" aria-invalid={!!error} />
      <FieldDescription className="tabular">{description ?? (n > 0 ? formatRupiah(n) : "Tulis angka tanpa titik.")}</FieldDescription>
      <Err msg={error} />
    </Field>
  );
}

export function FormDialog({
  open,
  onOpenChange,
  title,
  description,
  formId,
  pending,
  submitLabel = "Simpan",
  onSubmit,
  children,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  title: string;
  description?: string;
  formId: string;
  pending: boolean;
  submitLabel?: string;
  onSubmit: () => void;
  children: React.ReactNode;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description ? <DialogDescription>{description}</DialogDescription> : null}
        </DialogHeader>
        <form
          id={formId}
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            onSubmit();
          }}
        >
          <FieldGroup>{children}</FieldGroup>
        </form>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Batal
          </Button>
          <Button type="submit" form={formId} disabled={pending}>
            {pending ? <Spinner /> : null}
            {submitLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
