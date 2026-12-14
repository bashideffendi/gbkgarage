"use client";

import { CalendarCheckIcon, CheckIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState, type FormEvent } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { formatDuration } from "@/lib/duration";
import { formatRupiah } from "@/lib/money";
import { cn } from "@/lib/utils";
import { createBooking } from "@/modules/booking/actions";
import type { BookingFormValues } from "@/modules/booking/schema";
import { SlotGrid, type ClientSlot } from "./slot-grid";

export type ClientDay = {
  date: string;
  label: { weekday: string; day: string; month: string };
  closed: boolean;
  closedReason: string | null;
  slots: ClientSlot[];
};

type ServiceOption = { id: string; name: string; category: string; price: number; priceIsFrom: boolean; durationMin: number };
type GenerationOption = { code: string; label: string };

const FIELD_KEYS = ["serviceIds", "complaint", "date", "time", "name", "phone", "plate", "generation", "year"] as const;
type FieldKey = (typeof FIELD_KEYS)[number];

function hasOpenSlot(day: ClientDay) {
  return !day.closed && day.slots.some((s) => s.state === "available");
}

export function BookingForm({
  days,
  services,
  generations,
  initialServiceIds,
}: {
  days: ClientDay[];
  services: ServiceOption[];
  generations: GenerationOption[];
  initialServiceIds: string[];
}) {
  const router = useRouter();
  const [startedAt] = useState(() => Date.now());
  const [serverError, setServerError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const firstOpen = days.find(hasOpenSlot)?.date ?? "";

  // Validasi dilakukan server action (skema yang sama); pesan per field dipasang dari fieldErrors.
  // Sengaja tanpa react-hook-form/Zod di browser supaya JS halaman booking di bawah anggaran 200 KB gzip (SPEC 14).
  const [values, setValues] = useState<BookingFormValues>({
    serviceIds: initialServiceIds,
    complaint: "",
    date: firstOpen,
    time: "",
    name: "",
    phone: "",
    plate: "",
    generation: "",
    year: "",
  });
  const [errors, setErrors] = useState<Partial<Record<FieldKey, { message: string }>>>({});
  const [isSubmitting, setSubmitting] = useState(false);
  const { serviceIds, date, time } = values;
  function setValue<K extends FieldKey>(key: K, value: BookingFormValues[K]) {
    setValues((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => (prev[key] ? { ...prev, [key]: undefined } : prev));
  }
  const register = (key: Exclude<FieldKey, "serviceIds">) => ({
    name: key,
    value: values[key],
    onChange: (e: { target: { value: string } }) => setValue(key, e.target.value),
  });

  const selectedServices = useMemo(() => services.filter((s) => serviceIds.includes(s.id)), [services, serviceIds]);
  const estimate = selectedServices.reduce((sum, s) => sum + s.price, 0);
  const estimateIsFrom = selectedServices.some((s) => s.priceIsFrom);
  const duration = selectedServices.reduce((sum, s) => sum + s.durationMin, 0);
  const day = days.find((d) => d.date === date);
  const groups = useMemo(() => {
    const map = new Map<string, ServiceOption[]>();
    for (const s of services) map.set(s.category, [...(map.get(s.category) ?? []), s]);
    return [...map];
  }, [services]);

  function toggleService(id: string) {
    const next = serviceIds.includes(id) ? serviceIds.filter((x) => x !== id) : [...serviceIds, id];
    setValue("serviceIds", next);
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSubmitting) return;
    setServerError(null);
    setSubmitting(true);
    const honeypot = String(new FormData(event.currentTarget).get("website") ?? "");
    const result = await createBooking({ ...values, website: honeypot, startedAt });
    if (!result.ok) {
      setSubmitting(false);
      setServerError(result.error);
      const next: Partial<Record<FieldKey, { message: string }>> = {};
      for (const key of FIELD_KEYS) {
        const message = result.fieldErrors?.[key]?.[0];
        if (message) next[key] = { message };
      }
      setErrors(next);
      if (result.fieldErrors?.time) {
        // Slot baru saja terisi: muat ulang ketersediaan dari server.
        setValues((prev) => ({ ...prev, time: "" }));
        router.refresh();
      }
      return;
    }
    setDone(true);
    router.replace(`/b/${result.data.token}`);
  }

  return (
    <form onSubmit={onSubmit} noValidate className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-10">
      <div className="min-w-0 space-y-6">
        {serverError ? (
          <Alert variant="destructive" role="alert">
            <AlertDescription>{serverError}</AlertDescription>
          </Alert>
        ) : null}

        <Step number={1} title="Layanan dan keluhan" id="langkah-layanan">
          <fieldset aria-describedby={errors.serviceIds ? "layanan-error" : undefined}>
            <legend className="sr-only">Pilih layanan, boleh lebih dari satu</legend>
            <p className="text-[13px] text-muted-foreground">Boleh pilih lebih dari satu. Kalau belum yakin, cukup tulis keluhannya.</p>
            <div className="mt-4 space-y-5">
              {groups.map(([category, list]) => (
                <div key={category}>
                  <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">{category}</p>
                  <ul className="mt-2 grid gap-2 sm:grid-cols-2">
                    {list.map((s) => {
                      const checked = serviceIds.includes(s.id);
                      return (
                        <li key={s.id}>
                          <label
                            className={cn(
                              "relative flex h-full cursor-pointer items-start gap-3 rounded-sm border p-3 transition-colors has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/50",
                              checked ? "border-primary bg-primary/[0.04]" : "hover:bg-muted/60",
                            )}
                          >
                            <input type="checkbox" className="sr-only" checked={checked} onChange={() => toggleService(s.id)} />
                            <span
                              aria-hidden
                              className={cn(
                                "mt-0.5 grid size-4 shrink-0 place-items-center rounded-[3px] border",
                                checked ? "border-primary bg-primary text-primary-foreground" : "border-input bg-background",
                              )}
                            >
                              {checked ? <CheckIcon className="size-3" /> : null}
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="block text-sm font-medium">{s.name}</span>
                              <span className="mt-0.5 block text-[13px] text-muted-foreground">
                                <span className="tabular">
                                  {s.priceIsFrom ? "mulai " : ""}
                                  {formatRupiah(s.price)}
                                </span>{" "}
                                · ±{formatDuration(s.durationMin)}
                              </span>
                            </span>
                          </label>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </div>
            {errors.serviceIds ? (
              <p id="layanan-error" role="alert" className="mt-3 text-sm text-destructive">
                {errors.serviceIds.message}
              </p>
            ) : null}
          </fieldset>
          <Field data-invalid={!!errors.complaint} className="mt-6">
            <FieldLabel htmlFor="complaint">
              Keluhan atau catatan <span className="font-normal text-muted-foreground">(boleh dikosongkan)</span>
            </FieldLabel>
            <Textarea
              id="complaint"
              rows={3}
              placeholder="Misalnya: bunyi di roda depan kiri saat belok, AC kurang dingin"
              aria-invalid={!!errors.complaint}
              {...register("complaint")}
            />
            <FieldError errors={[errors.complaint]} />
          </Field>
        </Step>

        <Step number={2} title="Tanggal dan jam" id="langkah-jadwal">
      <div
            role="radiogroup"
            aria-label="Pilih tanggal"
            className="-mx-1 flex snap-x gap-2 overflow-x-auto px-1 pt-1 pb-3 [mask-image:linear-gradient(to_right,#000_calc(100%-48px),transparent)] pr-10"
          >
            {days.map((d) => {
              const open = hasOpenSlot(d);
              const checked = date === d.date;
              return (
                <label
                  key={d.date}
                  className={cn(
                    "relative flex w-[68px] shrink-0 snap-start flex-col items-center rounded-sm border py-2 text-center transition-colors has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/50",
                    !open
                      ? "cursor-not-allowed bg-muted/50 text-muted-foreground"
                      : checked
                        ? "cursor-pointer border-primary bg-primary text-primary-foreground"
                        : "cursor-pointer hover:bg-muted/60",
                  )}
                >
                  <input
                    type="radio"
                    name="tanggal"
                    className="sr-only"
                    value={d.date}
                    checked={checked}
                    disabled={!open}
                    aria-label={`${d.label.weekday} ${d.label.day} ${d.label.month}${d.closed ? ", tutup" : !open ? ", penuh" : ""}`}
                    onChange={() => {
                      setValue("date", d.date);
                      setValue("time", "");
                    }}
                  />
                  <span className="text-xs">{d.label.weekday}</span>
                  <span className="text-lg leading-tight font-semibold tabular">{d.label.day}</span>
                  <span className={cn("text-[11px]", checked ? "text-primary-foreground/85" : "text-muted-foreground")}>
                    {d.closed ? "Tutup" : !open ? "Penuh" : d.label.month}
                  </span>
                </label>
              );
            })}
          </div>
          <div className="mt-4">
            {day && hasOpenSlot(day) ? (
              <SlotGrid slots={day.slots} value={time} onChange={(v) => setValue("time", v)} invalid={!!errors.time} />
            ) : (
              <p className="rounded-sm border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">
                {days.some(hasOpenSlot) ? "Pilih tanggal yang masih ada slotnya." : "Semua slot 30 hari ke depan sudah penuh. Hubungi bengkel lewat WhatsApp."}
              </p>
            )}
            {errors.time || errors.date ? (
              <p role="alert" className="mt-3 text-sm text-destructive">
                {errors.time?.message ?? errors.date?.message}
              </p>
            ) : null}
          </div>
        </Step>

        <Step number={3} title="Data kamu dan mobil" id="langkah-data">
          <FieldGroup>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field data-invalid={!!errors.name}>
                <FieldLabel htmlFor="name">Nama</FieldLabel>
                <Input id="name" autoComplete="name" aria-invalid={!!errors.name} {...register("name")} />
                <FieldError errors={[errors.name]} />
              </Field>
              <Field data-invalid={!!errors.phone}>
                <FieldLabel htmlFor="phone">Nomor HP (WhatsApp)</FieldLabel>
                <Input id="phone" type="tel" inputMode="tel" autoComplete="tel" placeholder="0812-3456-7890" aria-invalid={!!errors.phone} {...register("phone")} />
                <FieldError errors={[errors.phone]} />
              </Field>
            </div>
            <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)_110px]">
              <Field data-invalid={!!errors.plate}>
                <FieldLabel htmlFor="plate">Plat nomor</FieldLabel>
                <Input
                  id="plate"
                  autoCapitalize="characters"
                  autoComplete="off"
                  placeholder="AD 1234 XY"
                  className="font-mono uppercase"
                  aria-invalid={!!errors.plate}
                  {...register("plate")}
                />
                <FieldError errors={[errors.plate]} />
              </Field>
              <Field data-invalid={!!errors.generation}>
                <FieldLabel htmlFor="generation">Generasi Sirion</FieldLabel>
                <NativeSelect id="generation" className="w-full" aria-invalid={!!errors.generation} {...register("generation")}>
                  <option value="" disabled>
                    Pilih generasi
                  </option>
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
                <FieldLabel htmlFor="year">
                  Tahun <span className="font-normal text-muted-foreground">(opsional)</span>
                </FieldLabel>
                <Input id="year" inputMode="numeric" maxLength={4} placeholder="2012" aria-invalid={!!errors.year} {...register("year")} />
                <FieldError errors={[errors.year]} />
              </Field>
            </div>
            <FieldDescription>Nomor HP hanya dipakai bengkel untuk mengabari jadwal dan progres servis.</FieldDescription>
          </FieldGroup>
        </Step>

        {/* Honeypot: tidak terlihat oleh orang, sering diisi bot. */}
        <div aria-hidden className="absolute -left-[9999px] h-px w-px overflow-hidden">
          <label htmlFor="website">Website</label>
          <input id="website" name="website" type="text" tabIndex={-1} autoComplete="off" />
        </div>
      </div>

      <aside className="lg:sticky lg:top-24 lg:self-start">
        <div className="rounded-md border bg-card">
          <h2 className="flex items-center gap-2 border-b px-5 py-4 font-semibold">
            <span className="grid size-6 place-items-center rounded-full bg-foreground text-xs text-background tabular">4</span>
            Ringkasan
          </h2>
          <dl className="space-y-4 px-5 py-4 text-sm">
            <div>
              <dt className="text-muted-foreground">Jadwal</dt>
              <dd className="mt-0.5 font-medium">
                {day && time ? (
                  <>
                    {day.label.weekday}, {day.label.day} {day.label.month} · <span className="tabular">{time.replace(":", ".")} WIB</span>
                  </>
                ) : (
                  <span className="font-normal text-muted-foreground">Belum dipilih</span>
                )}
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Layanan</dt>
              <dd className="mt-0.5">
                {selectedServices.length > 0 ? (
                  <ul className="space-y-1">
                    {selectedServices.map((s) => (
                      <li key={s.id} className="flex justify-between gap-3">
                        <span className="min-w-0">{s.name}</span>
                        <span className="shrink-0 text-muted-foreground tabular">{formatRupiah(s.price)}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <span className="text-muted-foreground">Belum dipilih, cukup keluhan</span>
                )}
              </dd>
            </div>
          </dl>
          {selectedServices.length > 0 ? (
            <div className="border-t px-5 py-4">
              <div className="flex items-baseline justify-between gap-4">
                <span className="font-semibold">Perkiraan biaya</span>
                <span className="text-[20px] font-semibold tabular">
                  {estimateIsFrom ? <span className="mr-1 text-sm font-normal text-muted-foreground">mulai</span> : null}
                  {formatRupiah(estimate)}
                </span>
              </div>
              <p className="mt-1 text-[13px] text-muted-foreground">
                Pengerjaan ±{formatDuration(duration)}. Biaya final mengikuti hasil pemeriksaan, dan pekerjaan tambahan baru dikerjakan setelah kamu setujui.
              </p>
            </div>
          ) : null}
          <div className="border-t px-5 py-4">
            <Button type="submit" size="lg" disabled={isSubmitting || done} className="h-11 w-full text-[15px]">
              {isSubmitting || done ? <Spinner /> : <CalendarCheckIcon aria-hidden />}
              Kirim booking
            </Button>
            <p className="mt-3 text-[13px] text-muted-foreground">Booking berstatus menunggu konfirmasi sampai bengkel mengonfirmasi lewat WhatsApp.</p>
          </div>
        </div>
      </aside>
    </form>
  );
}

function Step({ number, title, id, children }: { number: number; title: string; id: string; children: React.ReactNode }) {
  return (
    <section aria-labelledby={id} className="rounded-md border bg-card p-5 sm:p-6">
      <h2 id={id} className="flex items-center gap-2 font-semibold">
        <span aria-hidden className="grid size-6 place-items-center rounded-full bg-foreground text-xs text-background tabular">
          {number}
        </span>
        {title}
      </h2>
      <div className="mt-4">{children}</div>
    </section>
  );
}
