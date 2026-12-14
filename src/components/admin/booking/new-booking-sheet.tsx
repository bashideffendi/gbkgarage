"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { PlusIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { wibDateKey } from "@/lib/date";
import { formatRupiah } from "@/lib/money";
import { cn } from "@/lib/utils";
import { createAdminBooking } from "@/modules/booking/actions";
import { bookingFormSchema, type BookingFormValues } from "@/modules/booking/schema";
import { DaySlotPicker } from "./day-slot-picker";
import { useDaySlots } from "./use-day-slots";

type ServiceOption = { id: string; name: string; category: string; price: number };
type GenerationOption = { code: string; label: string };

const FIELD_KEYS = ["serviceIds", "complaint", "date", "time", "name", "phone", "plate", "generation", "year"] as const;

/** Booking dari telepon/WA: dibuat tim, langsung terkonfirmasi. Dibuka dari tombol atau ?baru=1 (command palette). */
export function NewBookingSheet({
  services,
  generations,
  defaultDate,
  openInitially = false,
}: {
  services: ServiceOption[];
  generations: GenerationOption[];
  defaultDate: string;
  openInitially?: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(openInitially);
  const [serverError, setServerError] = useState<string | null>(null);
  const form = useForm<BookingFormValues>({
    resolver: zodResolver(bookingFormSchema),
    defaultValues: { serviceIds: [], complaint: "", date: defaultDate, time: "", name: "", phone: "", plate: "", generation: "", year: "" },
  });
  const { errors, isSubmitting } = form.formState;
  const [date, serviceIds] = useWatch({ control: form.control, name: ["date", "serviceIds"] });
  const [reloadKey, setReloadKey] = useState(0);
  const slots = useDaySlots(date, { enabled: open, reloadKey });

  async function onSubmit(values: BookingFormValues) {
    setServerError(null);
    const result = await createAdminBooking(values);
    if (!result.ok) {
      setServerError(result.error);
      for (const key of FIELD_KEYS) {
        const message = result.fieldErrors?.[key]?.[0];
        if (message) form.setError(key, { message });
      }
      if (result.error.includes("Slot")) {
        form.setValue("time", "");
        setReloadKey((k) => k + 1);
      }
      return;
    }
    toast.success(`Booking ${result.data.code} dibuat dan terkonfirmasi.`);
    form.reset({ ...form.getValues(), serviceIds: [], complaint: "", time: "", name: "", phone: "", plate: "", generation: "", year: "" });
    setOpen(false);
    router.push(`/admin/booking?tanggal=${result.data.date}`);
    router.refresh();
  }

  function toggleService(id: string) {
    const next = serviceIds.includes(id) ? serviceIds.filter((x) => x !== id) : [...serviceIds, id];
    form.setValue("serviceIds", next, { shouldValidate: form.formState.isSubmitted });
  }

  return (
    <>
      <Button onClick={() => setOpen(true)}>
        <PlusIcon aria-hidden /> Booking baru
      </Button>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent className="w-full gap-0 overflow-y-auto sm:max-w-lg">
          <SheetHeader className="border-b">
            <SheetTitle>Booking baru</SheetTitle>
            <SheetDescription>Untuk booking lewat telepon atau WA. Langsung terkonfirmasi.</SheetDescription>
          </SheetHeader>
          <form id="booking-baru" onSubmit={form.handleSubmit(onSubmit)} noValidate className="space-y-6 p-4">
            {serverError ? (
              <p role="alert" className="rounded-sm bg-destructive/10 px-3 py-2 text-sm text-destructive">
                {serverError}
              </p>
            ) : null}
            <FieldGroup>
              <div className="grid grid-cols-2 gap-3">
                <Field data-invalid={!!errors.name}>
                  <FieldLabel htmlFor="nb-name">Nama</FieldLabel>
                  <Input id="nb-name" aria-invalid={!!errors.name} {...form.register("name")} />
                  <FieldError errors={[errors.name]} />
                </Field>
                <Field data-invalid={!!errors.phone}>
                  <FieldLabel htmlFor="nb-phone">Nomor HP</FieldLabel>
                  <Input id="nb-phone" type="tel" inputMode="tel" aria-invalid={!!errors.phone} {...form.register("phone")} />
                  <FieldError errors={[errors.phone]} />
                </Field>
              </div>
              <div className="grid grid-cols-[minmax(0,1fr)_88px] gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)_80px]">
                <Field data-invalid={!!errors.plate}>
                  <FieldLabel htmlFor="nb-plate">Plat</FieldLabel>
                  <Input id="nb-plate" className="font-mono uppercase" aria-invalid={!!errors.plate} {...form.register("plate")} />
                  <FieldError errors={[errors.plate]} />
                </Field>
                <Field data-invalid={!!errors.generation} className="order-last col-span-2 sm:order-none sm:col-span-1">
                  <FieldLabel htmlFor="nb-generation">Generasi</FieldLabel>
                  <select
                    id="nb-generation"
                    aria-invalid={!!errors.generation}
                    className="h-8 w-full rounded-sm border border-input bg-transparent px-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive dark:bg-input/30"
                    {...form.register("generation")}
                  >
                    <option value="">Pilih</option>
                    {generations.map((g) => (
                      <option key={g.code} value={g.code}>
                        {g.label}
                      </option>
                    ))}
                    <option value="LAINNYA">Belum tahu</option>
                  </select>
                  <FieldError errors={[errors.generation]} />
                </Field>
                <Field data-invalid={!!errors.year}>
                  <FieldLabel htmlFor="nb-year">Tahun</FieldLabel>
                  <Input id="nb-year" inputMode="numeric" maxLength={4} aria-invalid={!!errors.year} {...form.register("year")} />
                  <FieldError errors={[errors.year]} />
                </Field>
              </div>
            </FieldGroup>

            <fieldset>
              <legend className="text-sm font-medium">Layanan</legend>
              <ul className="mt-2 grid max-h-56 grid-cols-1 gap-1 overflow-y-auto rounded-sm border p-1">
                {services.map((s) => {
                  const checked = serviceIds.includes(s.id);
                  return (
                    <li key={s.id}>
                      <label className={cn("flex cursor-pointer items-center gap-2.5 rounded-sm px-2 py-1.5 text-sm hover:bg-muted", checked && "bg-muted")}>
                        <input type="checkbox" checked={checked} onChange={() => toggleService(s.id)} className="size-4 accent-primary" />
                        <span className="min-w-0 flex-1 truncate">{s.name}</span>
                        <span className="shrink-0 text-xs text-muted-foreground tabular">{formatRupiah(s.price)}</span>
                      </label>
                    </li>
                  );
                })}
              </ul>
              {errors.serviceIds ? <p className="mt-2 text-sm text-destructive">{errors.serviceIds.message}</p> : null}
            </fieldset>

            <Field data-invalid={!!errors.complaint}>
              <FieldLabel htmlFor="nb-complaint">Keluhan</FieldLabel>
              <Textarea id="nb-complaint" rows={2} aria-invalid={!!errors.complaint} {...form.register("complaint")} />
              <FieldError errors={[errors.complaint]} />
            </Field>

            <div className="space-y-3">
              <Field data-invalid={!!errors.date}>
                <FieldLabel htmlFor="nb-date">Tanggal</FieldLabel>
                <Input
                  id="nb-date"
                  type="date"
                  min={wibDateKey(new Date())}
                  aria-invalid={!!errors.date}
                  {...form.register("date", { onChange: () => form.setValue("time", "") })}
                />
              </Field>
              <Controller control={form.control} name="time" render={({ field }) => <DaySlotPicker state={slots} value={field.value} onChange={field.onChange} />} />
              {errors.time ? <p className="text-sm text-destructive">{errors.time.message}</p> : null}
            </div>
          </form>
          <SheetFooter className="border-t">
            <Button type="submit" form="booking-baru" disabled={isSubmitting}>
              {isSubmitting ? <Spinner /> : null}
              Simpan booking
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>
    </>
  );
}
