"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { StoreIcon, TruckIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type BaseSyntheticEvent } from "react";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { formatRupiah } from "@/lib/money";
import { cn } from "@/lib/utils";
import { placeOrder } from "@/modules/order/actions";
import { checkoutFormSchema, type CheckoutFormValues } from "@/modules/order/schema";
import { cart } from "./cart-store";
import { CartSkeleton, EmptyCart } from "./cart-view";
import { ProductImage } from "./product-card";
import { useCartProducts } from "./use-cart-products";

const FIELD_KEYS = ["name", "phone", "fulfillment", "address", "city", "postalCode", "notes"] as const;

export function CheckoutForm() {
  const router = useRouter();
  const { valid, subtotal, itemCount, blocked, loading, empty } = useCartProducts();
  const [startedAt] = useState(() => Date.now());
  const [serverError, setServerError] = useState<string | null>(null);
  const [placed, setPlaced] = useState(false);

  const form = useForm<CheckoutFormValues>({
    resolver: zodResolver(checkoutFormSchema),
    defaultValues: { name: "", phone: "", fulfillment: "PICKUP", address: "", city: "", postalCode: "", notes: "" },
  });
  const fulfillment = useWatch({ control: form.control, name: "fulfillment" });
  const { errors, isSubmitting } = form.formState;

  if (empty && !placed) return <EmptyCart />;
  if (loading || placed) return <CartSkeleton />;

  async function onSubmit(values: CheckoutFormValues, event?: BaseSyntheticEvent) {
    setServerError(null);
    const formEl = event?.target instanceof HTMLFormElement ? event.target : null;
    const honeypot = formEl ? String(new FormData(formEl).get("website") ?? "") : "";
    const result = await placeOrder({
      ...values,
      items: valid.map((r) => ({ productId: r.productId, qty: r.qty })),
      website: honeypot,
      startedAt,
    });
    if (!result.ok) {
      setServerError(result.error);
      for (const key of FIELD_KEYS) {
        const message = result.fieldErrors?.[key]?.[0];
        if (message) form.setError(key, { message });
      }
      return;
    }
    setPlaced(true);
    cart.clear();
    toast.success(`Pesanan ${result.data.code} dibuat.`);
    router.replace(`/o/${result.data.token}`);
  }

  return (
    <form onSubmit={form.handleSubmit(onSubmit)} noValidate className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_360px] lg:gap-10">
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
              <Input id="name" autoComplete="name" aria-invalid={!!errors.name} {...form.register("name")} />
              <FieldError errors={[errors.name]} />
            </Field>
            <Field data-invalid={!!errors.phone}>
              <FieldLabel htmlFor="phone">Nomor HP (WhatsApp)</FieldLabel>
              <Input id="phone" type="tel" inputMode="tel" autoComplete="tel" placeholder="0812-3456-7890" aria-invalid={!!errors.phone} {...form.register("phone")} />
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
              register={form.register("fulfillment")}
            />
            <FulfillmentOption
              value="SHIP"
              current={fulfillment}
              icon={<TruckIcon aria-hidden />}
              title="Kirim ke alamat"
              body="Ongkir diisi bengkel sebelum kamu membayar."
              register={form.register("fulfillment")}
            />
          </div>

          {fulfillment === "SHIP" ? (
            <FieldGroup className="mt-6">
              <Field data-invalid={!!errors.address}>
                <FieldLabel htmlFor="address">Alamat lengkap</FieldLabel>
                <Textarea id="address" rows={3} autoComplete="street-address" aria-invalid={!!errors.address} {...form.register("address")} />
                <FieldError errors={[errors.address]} />
              </Field>
              <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_140px]">
                <Field data-invalid={!!errors.city}>
                  <FieldLabel htmlFor="city">Kecamatan, kota/kabupaten</FieldLabel>
                  <Input id="city" autoComplete="address-level2" aria-invalid={!!errors.city} {...form.register("city")} />
                  <FieldError errors={[errors.city]} />
                </Field>
                <Field data-invalid={!!errors.postalCode}>
                  <FieldLabel htmlFor="postalCode">Kode pos</FieldLabel>
                  <Input id="postalCode" inputMode="numeric" autoComplete="postal-code" maxLength={5} aria-invalid={!!errors.postalCode} {...form.register("postalCode")} />
                  <FieldError errors={[errors.postalCode]} />
                </Field>
              </div>
            </FieldGroup>
          ) : null}
        </section>

        <section aria-labelledby="catatan-judul" className="rounded-md border bg-card p-5 sm:p-6">
          <Field data-invalid={!!errors.notes}>
            <FieldLabel htmlFor="notes" id="catatan-judul">
              Catatan untuk bengkel <span className="font-normal text-muted-foreground">(boleh dikosongkan)</span>
            </FieldLabel>
            <Textarea id="notes" rows={2} placeholder="Misalnya: tahun Sirion kamu, atau minta sekalian dipasang" aria-invalid={!!errors.notes} {...form.register("notes")} />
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
              <dd className={cn("text-right", fulfillment === "SHIP" ? "text-muted-foreground" : "font-medium tabular")}>
                {fulfillment === "SHIP" ? "Diisi bengkel" : formatRupiah(0)}
              </dd>
            </div>
          </dl>
          <div className="flex items-baseline justify-between gap-4 border-t px-5 py-4">
            <span className="font-semibold">{fulfillment === "SHIP" ? "Total sebelum ongkir" : "Total bayar"}</span>
            <span className="text-[20px] font-semibold tabular">{formatRupiah(subtotal)}</span>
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
  register,
}: {
  value: "SHIP" | "PICKUP";
  current: string;
  icon: React.ReactNode;
  title: string;
  body: string;
  register: ReturnType<ReturnType<typeof useForm<CheckoutFormValues>>["register"]>;
}) {
  const checked = current === value;
  return (
    <label
      className={cn(
        "flex cursor-pointer gap-3 rounded-md border p-4 transition-colors has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/50",
        checked ? "border-primary bg-primary/[0.04]" : "hover:bg-muted/60",
      )}
    >
      <input type="radio" value={value} className="sr-only" {...register} />
      <span className={cn("mt-0.5 [&_svg]:size-5", checked ? "text-primary" : "text-muted-foreground")}>{icon}</span>
      <span>
        <span className="block text-sm font-semibold">{title}</span>
        <span className="mt-0.5 block text-[13px] text-muted-foreground">{body}</span>
      </span>
    </label>
  );
}
