"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { CarFrontIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm, useWatch, type FieldValues, type Path, type PathValue, type UseFormReturn } from "react-hook-form";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { PlateChip } from "@/components/ui/plate-chip";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { checkInFromBooking, checkInWalkIn } from "@/modules/workorder/actions";
import { checkInBookingSchema, walkInSchema, type CheckInBookingInput, type WalkInInput } from "@/modules/workorder/schema";

export type MechanicOption = { id: string; name: string };
type GenerationOption = { code: string; label: string };

function MechanicPicker<T extends FieldValues>({ form, mechanics, idPrefix }: { form: UseFormReturn<T, unknown, unknown>; mechanics: MechanicOption[]; idPrefix: string }) {
  const name = "mechanicIds" as Path<T>;
  const selected = ((useWatch({ control: form.control, name }) as string[] | undefined) ?? []) as string[];
  if (mechanics.length === 0) return <p className="text-[13px] text-muted-foreground">Belum ada akun mekanik aktif. WO tetap bisa dibuat dan ditugaskan nanti.</p>;
  const toggle = (id: string) =>
    form.setValue(name, (selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id]) as PathValue<T, Path<T>>);
  return (
    <fieldset>
      <legend className="text-sm font-medium">Mekanik</legend>
      <div className="mt-2 flex flex-wrap gap-2">
        {mechanics.map((m) => (
          <label key={m.id} htmlFor={`${idPrefix}-m-${m.id}`} className="flex min-h-9 cursor-pointer items-center gap-2 rounded-sm border px-3 text-sm has-checked:border-primary has-checked:bg-primary/5">
            <input id={`${idPrefix}-m-${m.id}`} type="checkbox" checked={selected.includes(m.id)} onChange={() => toggle(m.id)} className="size-4 accent-primary" />
            {m.name}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function WorkFields<T extends FieldValues>({ form, idPrefix }: { form: UseFormReturn<T, unknown, unknown>; idPrefix: string }) {
  const errors = form.formState.errors as Record<string, { message?: string } | undefined>;
  return (
    <>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field data-invalid={!!errors.odometer}>
          <FieldLabel htmlFor={`${idPrefix}-odo`}>Odometer (km)</FieldLabel>
          <Input id={`${idPrefix}-odo`} inputMode="numeric" className="tabular" aria-invalid={!!errors.odometer} {...form.register("odometer" as Path<T>)} />
          <FieldError errors={[errors.odometer]} />
        </Field>
        <Field data-invalid={!!errors.promisedAt}>
          <FieldLabel htmlFor={`${idPrefix}-promised`}>Janji selesai (opsional)</FieldLabel>
          <Input id={`${idPrefix}-promised`} type="datetime-local" {...form.register("promisedAt" as Path<T>)} />
          <FieldError errors={[errors.promisedAt]} />
        </Field>
      </div>
      <Field data-invalid={!!errors.complaint}>
        <FieldLabel htmlFor={`${idPrefix}-complaint`}>Keluhan dan pekerjaan diminta</FieldLabel>
        <Textarea id={`${idPrefix}-complaint`} rows={3} aria-invalid={!!errors.complaint} {...form.register("complaint" as Path<T>)} />
        <FieldError errors={[errors.complaint]} />
      </Field>
    </>
  );
}

function applyServerErrors<T extends FieldValues>(form: UseFormReturn<T, unknown, unknown>, fieldErrors?: Record<string, string[] | undefined>) {
  for (const [key, messages] of Object.entries(fieldErrors ?? {})) if (messages?.[0]) form.setError(key as Path<T>, { message: messages[0] });
}

/** Check-in tanpa booking (walk-in). */
export function WalkInSheet({ mechanics, generations, openInitially = false }: { mechanics: MechanicOption[]; generations: GenerationOption[]; openInitially?: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(openInitially);
  const [serverError, setServerError] = useState<string | null>(null);
  const form = useForm<WalkInInput, unknown, unknown>({
    resolver: zodResolver(walkInSchema),
    defaultValues: { name: "", phone: "", plate: "", generation: "", year: "", odometer: "", complaint: "", promisedAt: "", mechanicIds: [] },
  });
  const { errors, isSubmitting } = form.formState;

  async function onSubmit() {
    const values = form.getValues();
    setServerError(null);
    const res = await checkInWalkIn(values);
    if (!res.ok) {
      setServerError(res.error);
      applyServerErrors(form, res.fieldErrors);
      return;
    }
    toast.success(`${res.data.code} dibuat. Mobil masuk antrean.`);
    form.reset();
    setOpen(false);
    router.push(`/admin/wo/${res.data.id}`);
  }

  return (
    <>
      <Button onClick={() => setOpen(true)}>
        <CarFrontIcon aria-hidden /> Check-in
      </Button>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent className="w-full gap-0 overflow-y-auto sm:max-w-lg">
          <SheetHeader className="border-b">
            <SheetTitle>Check-in mobil</SheetTitle>
            <SheetDescription>Untuk mobil datang tanpa booking. Mobil dengan booking di-check-in dari halaman Booking.</SheetDescription>
          </SheetHeader>
          <form id="walk-in" onSubmit={form.handleSubmit(onSubmit)} noValidate className="space-y-6 p-4">
            {serverError ? (
              <p role="alert" className="rounded-sm bg-destructive/10 px-3 py-2 text-sm text-destructive">
                {serverError}
              </p>
            ) : null}
            <FieldGroup>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Field data-invalid={!!errors.name}>
                  <FieldLabel htmlFor="wi-name">Nama</FieldLabel>
                  <Input id="wi-name" aria-invalid={!!errors.name} {...form.register("name")} />
                  <FieldError errors={[errors.name]} />
                </Field>
                <Field data-invalid={!!errors.phone}>
                  <FieldLabel htmlFor="wi-phone">Nomor HP</FieldLabel>
                  <Input id="wi-phone" type="tel" inputMode="tel" aria-invalid={!!errors.phone} {...form.register("phone")} />
                  <FieldError errors={[errors.phone]} />
                </Field>
              </div>
              <div className="grid grid-cols-[minmax(0,1fr)_88px] gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)_80px]">
                <Field data-invalid={!!errors.plate}>
                  <FieldLabel htmlFor="wi-plate">Plat</FieldLabel>
                  <Input id="wi-plate" className="font-mono uppercase" aria-invalid={!!errors.plate} {...form.register("plate")} />
                  <FieldError errors={[errors.plate]} />
                </Field>
                <Field data-invalid={!!errors.generation} className="order-last col-span-2 sm:order-none sm:col-span-1">
                  <FieldLabel htmlFor="wi-generation">Generasi</FieldLabel>
                  <NativeSelect id="wi-generation" aria-invalid={!!errors.generation} {...form.register("generation")}>
                    <option value="">Pilih</option>
                    {generations.map((g) => (
                      <option key={g.code} value={g.code}>
                        {g.label}
                      </option>
                    ))}
                    <option value="LAINNYA">Belum tahu</option>
                  </NativeSelect>
                  <FieldError errors={[errors.generation]} />
                </Field>
                <Field data-invalid={!!errors.year}>
                  <FieldLabel htmlFor="wi-year">Tahun</FieldLabel>
                  <Input id="wi-year" inputMode="numeric" maxLength={4} aria-invalid={!!errors.year} {...form.register("year")} />
                  <FieldError errors={[errors.year]} />
                </Field>
              </div>
              <WorkFields form={form} idPrefix="wi" />
              <MechanicPicker form={form} mechanics={mechanics} idPrefix="wi" />
            </FieldGroup>
          </form>
          <SheetFooter className="border-t">
            <Button type="submit" form="walk-in" disabled={isSubmitting}>
              {isSubmitting ? <Spinner /> : null}
              Buat WO
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>
    </>
  );
}

export type CheckInTarget = { bookingId: string; code: string; plate: string; customerName: string; complaint: string };

/** Check-in dari booking: data pelanggan & mobil sudah ada, tinggal odometer dan mekanik. */
export function CheckInBookingDialog({ target, mechanics, onClose }: { target: CheckInTarget | null; mechanics: MechanicOption[]; onClose: () => void }) {
  return (
    <Dialog open={!!target} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-lg">
        {target ? <CheckInBookingForm key={target.bookingId} target={target} mechanics={mechanics} onClose={onClose} /> : null}
      </DialogContent>
    </Dialog>
  );
}

function CheckInBookingForm({ target, mechanics, onClose }: { target: CheckInTarget; mechanics: MechanicOption[]; onClose: () => void }) {
  const router = useRouter();
  const [serverError, setServerError] = useState<string | null>(null);
  const form = useForm<CheckInBookingInput, unknown, unknown>({
    resolver: zodResolver(checkInBookingSchema),
    defaultValues: { bookingId: target.bookingId, odometer: "", complaint: target.complaint, promisedAt: "", mechanicIds: [] },
  });
  const { isSubmitting } = form.formState;

  async function onSubmit() {
    const values = form.getValues();
    setServerError(null);
    const res = await checkInFromBooking(values);
    if (!res.ok) {
      setServerError(res.error);
      applyServerErrors(form, res.fieldErrors);
      return;
    }
    toast.success(`${res.data.code} dibuat dari booking ${target.code}.`);
    onClose();
    router.push(`/admin/wo/${res.data.id}`);
  }

  return (
    <form onSubmit={form.handleSubmit(onSubmit)} noValidate className="space-y-5">
      <DialogHeader>
        <DialogTitle>Check-in {target.code}</DialogTitle>
        <DialogDescription className="flex flex-wrap items-center gap-2">
          <PlateChip plate={target.plate} /> {target.customerName}
        </DialogDescription>
      </DialogHeader>
      {serverError ? (
        <p role="alert" className="rounded-sm bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {serverError}
        </p>
      ) : null}
      <FieldGroup>
        <WorkFields form={form} idPrefix="ci" />
        <MechanicPicker form={form} mechanics={mechanics} idPrefix="ci" />
      </FieldGroup>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          Batal
        </Button>
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? <Spinner /> : null}
          Check-in
        </Button>
      </DialogFooter>
    </form>
  );
}
