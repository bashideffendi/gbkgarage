"use client";

import { MessageCircleIcon, StoreIcon, TruckIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { formatRupiah } from "@/lib/money";
import type { OngkirOption } from "@/lib/ongkir";
import { cn } from "@/lib/utils";
import { buildWaLink } from "@/lib/wa";
import { placeOrder } from "@/modules/order/actions";
import type { CheckoutFormValues } from "@/modules/order/schema";
import { cart } from "./cart-store";
import { CartSkeleton, EmptyCart } from "./cart-states";
import { ProductImage } from "./product-image";
import { useCartProducts } from "./use-cart-products";

const FIELD_KEYS = ["name", "phone", "fulfillment", "address", "city", "postalCode", "notes"] as const;
type FieldKey = (typeof FIELD_KEYS)[number];
type Errors = Partial<Record<FieldKey, { message: string }>>;

type Quote = { status: "idle" } | { status: "loading" } | { status: "ready"; city: string; options: OngkirOption[] } | { status: "fallback"; city: string; message?: string };

export function CheckoutForm({ waNumber }: { waNumber: string | null }) {
  const router = useRouter();
  const { valid, subtotal, itemCount, blocked, loading, empty } = useCartProducts();
  const [startedAt] = useState(() => Date.now());
  const [serverError, setServerError] = useState<string | null>(null);
  const [placed, setPlaced] = useState(false);

  // Validasi oleh server action (skema yang sama); tanpa react-hook-form/Zod di browser supaya JS awal
  // halaman checkout di bawah anggaran 200 KB gzip (SPEC 14).
  const [values, setValues] = useState<CheckoutFormValues>({ name: "", phone: "", fulfillment: "PICKUP", address: "", city: "", postalCode: "", notes: "" });
  const [errors, setErrors] = useState<Errors>({});
  const [isSubmitting, setSubmitting] = useState(false);
  const { fulfillment, city } = values;
  const register = (key: Exclude<FieldKey, "fulfillment">) => ({
    name: key,
    value: values[key] ?? "",
    onChange: (e: { target: { value: string } }) => {
      setValues((prev) => ({ ...prev, [key]: e.target.value }));
      setErrors((prev) => (prev[key] ? { ...prev, [key]: undefined } : prev));
    },
  });
  const [quote, setQuote] = useState<Quote>({ status: "idle" });
  const [choice, setChoice] = useState<string | null>(null);
  // Tarif hanya berlaku untuk kota yang dicek; kalau kota diubah, pilihan gugur.
  const activeQuote = (quote.status === "ready" || quote.status === "fallback") && quote.city !== city.trim() ? null : quote;
  const options = activeQuote?.status === "ready" ? activeQuote.options : [];
  const chosen = options.find((o) => optionKey(o) === choice) ?? null;
  const shippingCost = fulfillment === "PICKUP" ? 0 : (chosen?.cost ?? null);

  if (empty && !placed) return <EmptyCart />;
  if (loading || placed) return <CartSkeleton />;

  async function checkOngkir() {
    const destination = city.trim();
    if (destination.length < 3) {
      setErrors((prev) => ({ ...prev, city: { message: "Isi kecamatan dan kota/kabupaten dulu." } }));
      return;
    }
    setQuote({ status: "loading" });
    setChoice(null);
    try {
      const res = await fetch("/api/ongkir", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ destination, items: valid.map((r) => ({ productId: r.productId, qty: r.qty })) }),
      });
      const body = (await res.json()) as { options?: OngkirOption[]; fallback?: boolean; error?: string };
      if (!body.fallback && body.options && body.options.length > 0) {
        setQuote({ status: "ready", city: destination, options: body.options });
        setChoice(optionKey(body.options[0]!));
      } else setQuote({ status: "fallback", city: destination, message: body.error });
    } catch {
      setQuote({ status: "fallback", city: destination });
    }
  }

  const waOngkirLink = waNumber ? buildWaLink(waNumber, `Halo GBK Garage, saya mau tanya ongkir kirim part ke ${city.trim() || "(kota saya)"}.`) : null;

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSubmitting) return;
    setServerError(null);
    setSubmitting(true);
    const honeypot = String(new FormData(event.currentTarget).get("website") ?? "");
    const result = await placeOrder({
      ...values,
      courier: values.fulfillment === "SHIP" ? chosen?.courier : undefined,
      courierService: values.fulfillment === "SHIP" ? chosen?.service : undefined,
      items: valid.map((r) => ({ productId: r.productId, qty: r.qty })),
      website: honeypot,
      startedAt,
    });
    if (!result.ok) {
      setSubmitting(false);
      setServerError(result.error);
      const next: Errors = {};
      for (const key of FIELD_KEYS) {
        const message = result.fieldErrors?.[key]?.[0];
        if (message) next[key] = { message };
      }
      setErrors(next);
      return;
    }
    setPlaced(true);
    cart.clear();
    toast.success(`Pesanan ${result.data.code} dibuat.`);
    router.replace(`/o/${result.data.token}`);
  }

  return (
    <form onSubmit={onSubmit} noValidate className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_360px] lg:gap-10">
      <div className="space-y-8">
        {serverError ? (
          <Alert variant="destructive" role="alert">
            <AlertDescription>{serverError}</AlertDescription>
          </Alert>
        ) : null}

        <section aria-labelledby="data-pemesan" className="rounded-md border bg-card p-5 sm:p-6">
          <h2 id="data-pemesan" className="font-semibold">
            Data pemesan
          </h2>
          <FieldGroup className="mt-5">
            <Field data-invalid={!!errors.name}>
              <FieldLabel htmlFor="name">Nama</FieldLabel>
              <Input id="name" autoComplete="name" aria-invalid={!!errors.name} {...register("name")} />
              <FieldError errors={[errors.name]} />
            </Field>
            <Field data-invalid={!!errors.phone}>
              <FieldLabel htmlFor="phone">Nomor HP (WhatsApp)</FieldLabel>
              <Input id="phone" type="tel" inputMode="tel" autoComplete="tel" placeholder="0812-3456-7890" aria-invalid={!!errors.phone} {...register("phone")} />
              <FieldDescription>Dipakai bengkel untuk mengabari status pesanan.</FieldDescription>
              <FieldError errors={[errors.phone]} />
            </Field>
          </FieldGroup>
        </section>

        <section aria-labelledby="pengambilan" className="rounded-md border bg-card p-5 sm:p-6">
          <h2 id="pengambilan" className="font-semibold">
            Cara terima barang
          </h2>
          <div role="radiogroup" aria-labelledby="pengambilan" className="mt-5 grid gap-3 sm:grid-cols-2">
            <FulfillmentOption
              value="PICKUP"
              current={fulfillment}
              icon={<StoreIcon aria-hidden />}
              title="Ambil di bengkel"
              body="Tanpa ongkir. Bisa sekalian servis."
              onSelect={() => setValues((prev) => ({ ...prev, fulfillment: "PICKUP" }))}
            />
            <FulfillmentOption
              value="SHIP"
              current={fulfillment}
              icon={<TruckIcon aria-hidden />}
              title="Kirim ke alamat"
              body="Cek ongkir langsung, atau bengkel yang mengisi."
              onSelect={() => setValues((prev) => ({ ...prev, fulfillment: "SHIP" }))}
            />
          </div>

          {fulfillment === "SHIP" ? (
            <FieldGroup className="mt-6">
              <Field data-invalid={!!errors.address}>
                <FieldLabel htmlFor="address">Alamat lengkap</FieldLabel>
                <Textarea id="address" rows={3} autoComplete="street-address" aria-invalid={!!errors.address} {...register("address")} />
                <FieldError errors={[errors.address]} />
              </Field>
              <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_140px]">
                <Field data-invalid={!!errors.city}>
                  <FieldLabel htmlFor="city">Kecamatan, kota/kabupaten</FieldLabel>
                  <Input id="city" autoComplete="address-level2" aria-invalid={!!errors.city} {...register("city")} />
                  <FieldError errors={[errors.city]} />
                </Field>
                <Field data-invalid={!!errors.postalCode}>
                  <FieldLabel htmlFor="postalCode">Kode pos</FieldLabel>
                  <Input id="postalCode" inputMode="numeric" autoComplete="postal-code" maxLength={5} aria-invalid={!!errors.postalCode} {...register("postalCode")} />
                  <FieldError errors={[errors.postalCode]} />
                </Field>
              </div>
              <div className="rounded-md border border-dashed p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold">Ongkir</p>
                    <p className="text-[13px] text-muted-foreground">Cek tarif ke kotamu, atau lewati dan bengkel yang mengisi ongkir.</p>
                  </div>
                  <Button type="button" variant="outline" onClick={checkOngkir} disabled={quote.status === "loading"}>
                    {quote.status === "loading" ? <Spinner /> : <TruckIcon aria-hidden />}
                    Cek ongkir
                  </Button>
                </div>
                {quote.status === "loading" ? (
                  <div className="mt-4 space-y-2" aria-busy>
                    <div className="h-12 animate-pulse rounded-md bg-muted" />
                    <div className="h-12 animate-pulse rounded-md bg-muted" />
                  </div>
                ) : null}
                {options.length > 0 ? (
                  <div role="radiogroup" aria-label="Pilihan kurir" className="mt-4 grid gap-2">
                    {options.map((o) => {
                      const key = optionKey(o);
                      const checked = key === choice;
                      return (
                        <label
                          key={key}
                          className={cn(
                            "flex cursor-pointer items-center justify-between gap-3 rounded-md border px-4 py-3 text-sm has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/50",
                            checked ? "border-primary bg-primary/[0.04]" : "hover:bg-muted/60",
                          )}
                        >
                          <input type="radio" name="ongkir" value={key} checked={checked} onChange={() => setChoice(key)} className="sr-only" />
                          <span>
                            <span className="font-semibold uppercase">{o.courier}</span> {o.service}
                            <span className="block text-[13px] text-muted-foreground">{o.etd ? `Estimasi ${o.etd.replace(/\s*hari/i, "")} hari` : o.description}</span>
                          </span>
                          <span className="font-medium tabular">{formatRupiah(o.cost)}</span>
                        </label>
                      );
                    })}
                  </div>
                ) : null}
                {activeQuote?.status === "fallback" ? (
                  <div className="mt-4 rounded-md bg-muted/60 p-3 text-[13px]">
                    <p>{activeQuote.message ?? "Tarif otomatis belum tersedia untuk tujuan ini."} Kamu tetap bisa membuat pesanan; bengkel mengisi ongkir sebelum kamu membayar.</p>
                    {waOngkirLink ? (
                      <a href={waOngkirLink} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex items-center gap-1.5 font-medium text-primary underline-offset-4 hover:underline">
                        <MessageCircleIcon aria-hidden className="size-4" />
                        Tanya ongkir via WA
                      </a>
                    ) : null}
                  </div>
                ) : null}
              </div>
            </FieldGroup>
          ) : null}
        </section>

        <section aria-labelledby="catatan-judul" className="rounded-md border bg-card p-5 sm:p-6">
          <Field data-invalid={!!errors.notes}>
            <FieldLabel htmlFor="notes" id="catatan-judul">
              Catatan untuk bengkel <span className="font-normal text-muted-foreground">(boleh dikosongkan)</span>
            </FieldLabel>
            <Textarea id="notes" rows={2} placeholder="Misalnya: tahun Sirion kamu, atau minta sekalian dipasang" aria-invalid={!!errors.notes} {...register("notes")} />
            <FieldError errors={[errors.notes]} />
          </Field>
        </section>

        {/* Honeypot: tidak terlihat oleh orang, sering diisi bot. */}
        <div aria-hidden className="absolute -left-[9999px] h-px w-px overflow-hidden">
          <label htmlFor="website">Website</label>
          <input id="website" name="website" type="text" tabIndex={-1} autoComplete="off" />
        </div>
      </div>

      <aside className="lg:sticky lg:top-24 lg:self-start">
        <div className="rounded-md border bg-card">
          <h2 className="border-b px-5 py-4 font-semibold">Pesananmu</h2>
          <ul className="max-h-80 divide-y overflow-y-auto">
            {valid.map((row) => (
              <li key={row.productId} className="flex items-center gap-3 px-5 py-3">
                <ProductImage src={row.product.imageUrl} alt="" className="size-12 shrink-0 rounded-sm border" />
                <div className="min-w-0 flex-1 text-sm">
                  <p className="truncate font-medium">{row.product.name}</p>
                  <p className="text-muted-foreground tabular">
                    {row.qty} × {formatRupiah(row.product.price)}
                  </p>
                </div>
                <p className="shrink-0 text-sm font-medium tabular">{formatRupiah(row.qty * row.product.price)}</p>
              </li>
            ))}
          </ul>
          <dl className="space-y-2 border-t px-5 py-4 text-sm">
            <div className="flex justify-between gap-4">
              <dt className="text-muted-foreground">Harga barang ({itemCount})</dt>
              <dd className="font-medium tabular">{formatRupiah(subtotal)}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-muted-foreground">Ongkir</dt>
              <dd className={cn("text-right", shippingCost === null ? "text-muted-foreground" : "font-medium tabular")}>
                {shippingCost === null ? "Diisi bengkel" : formatRupiah(shippingCost)}
              </dd>
            </div>
          </dl>
          <div className="flex items-baseline justify-between gap-4 border-t px-5 py-4">
            <span className="font-semibold">{shippingCost === null ? "Total sebelum ongkir" : "Total bayar"}</span>
            <span className="text-[20px] font-semibold tabular">{formatRupiah(subtotal + (shippingCost ?? 0))}</span>
          </div>
          <div className="border-t px-5 py-4">
            <Button type="submit" size="lg" disabled={isSubmitting || blocked || itemCount === 0} className="h-11 w-full text-[15px]">
              {isSubmitting ? <Spinner /> : null}
              Buat pesanan
            </Button>
            {blocked ? (
              <p className="mt-3 text-[13px] text-attention">
                Ada barang yang habis di keranjang. <Link href="/keranjang" className="underline">Perbarui keranjang</Link>.
              </p>
            ) : (
              <p className="mt-3 text-[13px] text-muted-foreground">
                Setelah pesanan dibuat, kamu mendapat link halaman pesanan berisi status dan cara bayar. Stok ditahan 24 jam.
              </p>
            )}
          </div>
        </div>
      </aside>
    </form>
  );
}

function FulfillmentOption({
  value,
  current,
  icon,
  title,
  body,
  onSelect,
}: {
  value: "SHIP" | "PICKUP";
  current: string;
  icon: React.ReactNode;
  title: string;
  body: string;
  onSelect: () => void;
}) {
  const checked = current === value;
  return (
    <label
      className={cn(
        "flex cursor-pointer gap-3 rounded-md border p-4 transition-colors has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/50",
        checked ? "border-primary bg-primary/[0.04]" : "hover:bg-muted/60",
      )}
    >
      <input type="radio" name="fulfillment" value={value} className="sr-only" checked={checked} onChange={onSelect} />
      <span className={cn("mt-0.5 [&_svg]:size-5", checked ? "text-primary" : "text-muted-foreground")}>{icon}</span>
      <span>
        <span className="block text-sm font-semibold">{title}</span>
        <span className="mt-0.5 block text-[13px] text-muted-foreground">{body}</span>
      </span>
    </label>
  );
}

function optionKey(o: OngkirOption): string {
  return `${o.courier}|${o.service}`;
}
