"use client";

import { PencilIcon, PlusIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { saveSupplier } from "@/modules/inventory/actions";

export type SupplierValue = { id: string; name: string; phone: string | null; address: string | null; notes: string | null; active: boolean };

export function SupplierDialog({ supplier }: { supplier?: SupplierValue }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});
  const [form, setForm] = useState(() => ({
    name: supplier?.name ?? "",
    phone: supplier?.phone ?? "",
    address: supplier?.address ?? "",
    notes: supplier?.notes ?? "",
    active: supplier?.active ?? true,
  }));
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setForm((f) => ({ ...f, [k]: e.target.value }));

  function submit(e: React.FormEvent) {
    e.preventDefault();
    start(async () => {
      const res = await saveSupplier({ id: supplier?.id, ...form });
      if (!res.ok) {
        setErrors(Object.fromEntries(Object.entries(res.fieldErrors ?? {}).map(([k, v]) => [k, v?.[0]])));
        toast.error(res.error);
        return;
      }
      toast.success(supplier ? "Supplier diperbarui." : "Supplier ditambahkan.");
      setOpen(false);
      router.refresh();
    });
  }

  return (
    <>
      {supplier ? (
        <Button variant="ghost" size="icon" aria-label={`Ubah ${supplier.name}`} onClick={() => setOpen(true)}>
          <PencilIcon aria-hidden />
        </Button>
      ) : (
        <Button onClick={() => setOpen(true)}>
          <PlusIcon aria-hidden /> Supplier baru
        </Button>
      )}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{supplier ? "Ubah supplier" : "Supplier baru"}</DialogTitle>
            <DialogDescription>Dipakai saat mencatat pembelian stok.</DialogDescription>
          </DialogHeader>
          <form id="supplier-form" onSubmit={submit} noValidate>
            <FieldGroup>
              <Field data-invalid={!!errors.name}>
                <FieldLabel htmlFor="sup-name">Nama</FieldLabel>
                <Input id="sup-name" value={form.name} onChange={set("name")} aria-invalid={!!errors.name} />
                <FieldError errors={errors.name ? [{ message: errors.name }] : []} />
              </Field>
              <Field data-invalid={!!errors.phone}>
                <FieldLabel htmlFor="sup-phone">Nomor HP/WA</FieldLabel>
                <Input id="sup-phone" type="tel" inputMode="tel" value={form.phone} onChange={set("phone")} aria-invalid={!!errors.phone} />
                <FieldError errors={errors.phone ? [{ message: errors.phone }] : []} />
              </Field>
              <Field>
                <FieldLabel htmlFor="sup-address">Alamat</FieldLabel>
                <Input id="sup-address" value={form.address} onChange={set("address")} />
              </Field>
              <Field>
                <FieldLabel htmlFor="sup-notes">Catatan</FieldLabel>
                <Textarea id="sup-notes" rows={2} value={form.notes} onChange={set("notes")} placeholder="Mis. termin bayar, jam kirim" />
              </Field>
              {supplier ? (
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" className="size-4" checked={form.active} onChange={(e) => setForm((f) => ({ ...f, active: e.target.checked }))} />
                  Masih aktif
                </label>
              ) : null}
            </FieldGroup>
          </form>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Batal
            </Button>
            <Button type="submit" form="supplier-form" disabled={pending}>
              {pending ? <Spinner /> : null}
              Simpan
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
