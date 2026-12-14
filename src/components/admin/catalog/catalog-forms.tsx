"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { ImageUpIcon, PackagePlusIcon, PencilIcon, PlusIcon, ScaleIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { useForm, useWatch, type FieldValues, type Path, type UseFormReturn } from "react-hook-form";
import { toast } from "sonner";
import { ProductThumb } from "@/components/admin/catalog/product-thumb";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { uploadPhoto } from "@/components/admin/wo/photo-uploader";
import { adjustProductStock, saveProduct, saveService, setProductPhoto } from "@/modules/catalog/actions";
import type { AdminProduct, AdminService } from "@/modules/catalog/queries";
import { productSchema, serviceSchema, stockAdjustSchema, type ProductInput, type ServiceInput, type StockAdjustInput } from "@/modules/catalog/schema";

type Form<T extends FieldValues> = UseFormReturn<T, unknown, unknown>;

function applyServerErrors<T extends FieldValues>(form: Form<T>, fieldErrors?: Record<string, string[] | undefined>) {
  for (const [key, messages] of Object.entries(fieldErrors ?? {})) if (messages?.[0]) form.setError(key as Path<T>, { message: messages[0] });
}

function TextField<T extends FieldValues>({
  form,
  name,
  label,
  id,
  hint,
  ...rest
}: { form: Form<T>; name: Path<T>; label: string; id: string; hint?: string } & Omit<React.ComponentProps<"input">, "name" | "form" | "id">) {
  const error = (form.formState.errors as Record<string, { message?: string } | undefined>)[name];
  return (
    <Field data-invalid={!!error}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Input id={id} aria-invalid={!!error} {...rest} {...form.register(name)} />
      {hint ? <FieldDescription>{hint}</FieldDescription> : null}
      <FieldError errors={[error]} />
    </Field>
  );
}

function Check<T extends FieldValues>({ form, name, label, id }: { form: Form<T>; name: Path<T>; label: string; id: string }) {
  return (
    <label htmlFor={id} className="flex min-h-9 cursor-pointer items-center gap-2 text-sm">
      <input id={id} type="checkbox" className="size-4 accent-primary" {...form.register(name)} />
      {label}
    </label>
  );
}

function ServerError({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p role="alert" className="rounded-sm bg-destructive/10 px-3 py-2 text-sm text-destructive">
      {message}
    </p>
  );
}

// ── Jasa ──

export function ServiceSheet({ service, trigger }: { service?: AdminService; trigger?: "button" | "icon" }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      {trigger === "icon" ? (
        <Button variant="ghost" size="icon-sm" aria-label={`Ubah ${service?.name ?? "jasa"}`} onClick={() => setOpen(true)}>
          <PencilIcon />
        </Button>
      ) : (
        <Button onClick={() => setOpen(true)}>
          <PlusIcon aria-hidden /> Jasa Baru
        </Button>
      )}
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-lg">{open ? <ServiceForm service={service} onDone={() => setOpen(false)} /> : null}</SheetContent>
      </Sheet>
    </>
  );
}

function ServiceForm({ service, onDone }: { service?: AdminService; onDone: () => void }) {
  const router = useRouter();
  const [serverError, setServerError] = useState<string | null>(null);
  const form = useForm<ServiceInput, unknown, unknown>({
    resolver: zodResolver(serviceSchema),
    defaultValues: {
      id: service?.id,
      name: service?.name ?? "",
      category: service?.category ?? "",
      kind: service?.kind ?? "SERVICE",
      price: service ? String(service.price) : "",
      priceIsFrom: service?.priceIsFrom ?? false,
      durationMin: service ? String(service.durationMin) : "60",
      description: service?.description ?? "",
      showOnWebsite: service?.showOnWebsite ?? true,
      active: service?.active ?? true,
    },
  });
  async function onSubmit() {
    setServerError(null);
    const res = await saveService(form.getValues());
    if (!res.ok) {
      setServerError(res.error);
      applyServerErrors(form, res.fieldErrors);
      return;
    }
    toast.success(service ? "Jasa disimpan." : "Jasa ditambahkan.");
    onDone();
    router.refresh();
  }
  return (
    <form onSubmit={form.handleSubmit(onSubmit)} noValidate className="flex min-h-full flex-col">
      <SheetHeader>
        <SheetTitle>{service ? "Ubah Jasa" : "Jasa Baru"}</SheetTitle>
        <SheetDescription>Harga dipakai di website, booking, dan estimasi.</SheetDescription>
      </SheetHeader>
      <div className="flex-1 space-y-4 px-4">
        <ServerError message={serverError} />
        <FieldGroup>
          <TextField form={form} name="name" id="sv-name" label="Nama jasa" />
          <div className="grid grid-cols-2 gap-3">
            <TextField form={form} name="category" id="sv-cat" label="Kategori" placeholder="Mis. Servis berkala" />
            <Field>
              <FieldLabel htmlFor="sv-kind">Jenis</FieldLabel>
              <NativeSelect id="sv-kind" {...form.register("kind")}>
                <option value="SERVICE">Jasa</option>
                <option value="PACKAGE">Paket</option>
              </NativeSelect>
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <TextField form={form} name="price" id="sv-price" label="Harga (Rp)" inputMode="numeric" className="tabular" />
            <TextField form={form} name="durationMin" id="sv-dur" label="Durasi (menit)" inputMode="numeric" className="tabular" />
          </div>
          <Check form={form} name="priceIsFrom" id="sv-from" label={'Tulis "mulai" di website (harga tergantung kondisi)'} />
          <Field>
            <FieldLabel htmlFor="sv-desc">Deskripsi (opsional)</FieldLabel>
            <Textarea id="sv-desc" rows={3} {...form.register("description")} />
          </Field>
          <div>
            <Check form={form} name="showOnWebsite" id="sv-web" label="Tampil di website" />
            <Check form={form} name="active" id="sv-active" label="Aktif (bisa dipilih di booking dan estimasi)" />
          </div>
        </FieldGroup>
      </div>
      <SheetFooter>
        <Button type="submit" disabled={form.formState.isSubmitting}>
          {form.formState.isSubmitting ? <Spinner /> : null}
          Simpan
        </Button>
      </SheetFooter>
    </form>
  );
}

// ── Produk ──

type Category = { id: string; name: string };
type Generation = { code: string; label: string };

export function ProductSheet({
  product,
  categories,
  generations,
  canCost,
  trigger,
}: {
  product?: AdminProduct;
  categories: Category[];
  generations: Generation[];
  canCost: boolean;
  trigger?: "button" | "icon";
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      {trigger === "icon" ? (
        <Button variant="ghost" size="icon-sm" aria-label={`Ubah ${product?.name ?? "produk"}`} onClick={() => setOpen(true)}>
          <PencilIcon />
        </Button>
      ) : (
        <Button onClick={() => setOpen(true)}>
          <PackagePlusIcon aria-hidden /> Produk Baru
        </Button>
      )}
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
          {open ? <ProductForm product={product} categories={categories} generations={generations} canCost={canCost} onDone={() => setOpen(false)} /> : null}
        </SheetContent>
      </Sheet>
    </>
  );
}

function ProductForm({ product, categories, generations, canCost, onDone }: { product?: AdminProduct; categories: Category[]; generations: Generation[]; canCost: boolean; onDone: () => void }) {
  const router = useRouter();
  const [serverError, setServerError] = useState<string | null>(null);
  const form = useForm<ProductInput, unknown, unknown>({
    resolver: zodResolver(productSchema),
    defaultValues: {
      id: product?.id,
      sku: product?.sku ?? "",
      barcode: product?.barcode ?? "",
      name: product?.name ?? "",
      categoryId: product?.categoryId ?? categories[0]?.id ?? "",
      brand: product?.brand ?? "",
      compatibleGenerations: product?.compatibleGenerations ?? [],
      unit: product?.unit ?? "pcs",
      price: product ? String(product.price) : "",
      costAvg: product?.costAvg != null ? String(product.costAvg) : "",
      minStock: product ? String(product.minStock) : "0",
      weightGram: product ? String(product.weightGram) : "0",
      description: product?.description ?? "",
      showInStore: product?.showInStore ?? true,
      active: product?.active ?? true,
    },
  });
  const gens = (useWatch({ control: form.control, name: "compatibleGenerations" }) ?? []) as string[];
  async function onSubmit() {
    setServerError(null);
    const values = form.getValues();
    const res = await saveProduct(canCost ? values : { ...values, costAvg: "" });
    if (!res.ok) {
      setServerError(res.error);
      applyServerErrors(form, res.fieldErrors);
      return;
    }
    toast.success(product ? "Produk disimpan." : "Produk ditambahkan.");
    onDone();
    router.refresh();
  }
  return (
    <form onSubmit={form.handleSubmit(onSubmit)} noValidate className="flex min-h-full flex-col">
      <SheetHeader>
        <SheetTitle>{product ? "Ubah Produk" : "Produk Baru"}</SheetTitle>
        <SheetDescription>{product ? "Stok diubah lewat Sesuaikan stok, pembelian, atau opname." : "Stok awal diisi pemilik lewat Sesuaikan stok."}</SheetDescription>
      </SheetHeader>
      <div className="flex-1 space-y-4 px-4">
        <ServerError message={serverError} />
        {product ? <ProductPhotoField productId={product.id} name={product.name} initial={product.photo?.thumb ?? null} /> : null}
        <FieldGroup>
          <TextField form={form} name="name" id="pd-name" label="Nama produk" />
          <div className="grid grid-cols-2 gap-3">
            <TextField form={form} name="sku" id="pd-sku" label="SKU" className="font-mono uppercase" />
            <TextField form={form} name="barcode" id="pd-barcode" label="Barcode (opsional)" className="font-mono" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field>
              <FieldLabel htmlFor="pd-cat">Kategori</FieldLabel>
              <NativeSelect id="pd-cat" {...form.register("categoryId")}>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </NativeSelect>
            </Field>
            <TextField form={form} name="brand" id="pd-brand" label="Merek (opsional)" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <TextField form={form} name="price" id="pd-price" label="Harga jual (Rp)" inputMode="numeric" className="tabular" />
            {canCost ? (
              <TextField form={form} name="costAvg" id="pd-cost" label="Harga modal (Rp)" inputMode="numeric" className="tabular" hint="Hanya terlihat oleh pemilik." />
            ) : (
              <TextField form={form} name="unit" id="pd-unit" label="Satuan" />
            )}
          </div>
          <div className="grid grid-cols-3 gap-3">
            {canCost ? <TextField form={form} name="unit" id="pd-unit" label="Satuan" /> : null}
            <TextField form={form} name="minStock" id="pd-min" label="Stok minimum" inputMode="numeric" className="tabular" />
            <TextField form={form} name="weightGram" id="pd-weight" label="Berat (gram)" inputMode="numeric" className="tabular" />
          </div>
          <fieldset>
            <legend className="text-sm font-medium">Cocok untuk generasi</legend>
            <p className="text-[13px] text-muted-foreground">Kosongkan bila cocok untuk semua Sirion.</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {generations.map((g) => {
                const on = gens.includes(g.code);
                return (
                  <button
                    key={g.code}
                    type="button"
                    aria-pressed={on}
                    onClick={() => form.setValue("compatibleGenerations", on ? gens.filter((x) => x !== g.code) : [...gens, g.code])}
                    className={on ? "min-h-9 rounded-sm border border-primary bg-primary/10 px-3 text-sm font-medium text-primary" : "min-h-9 rounded-sm border px-3 text-sm hover:bg-muted"}
                  >
                    {g.label}
                  </button>
                );
              })}
            </div>
          </fieldset>
          <Field>
            <FieldLabel htmlFor="pd-desc">Deskripsi (opsional)</FieldLabel>
            <Textarea id="pd-desc" rows={3} {...form.register("description")} />
          </Field>
          <div>
            <Check form={form} name="showInStore" id="pd-store" label="Tampil di toko online" />
            <Check form={form} name="active" id="pd-active" label="Aktif" />
          </div>
        </FieldGroup>
      </div>
      <SheetFooter>
        <Button type="submit" disabled={form.formState.isSubmitting}>
          {form.formState.isSubmitting ? <Spinner /> : null}
          Simpan
        </Button>
      </SheetFooter>
    </form>
  );
}

/** Foto utama produk: unggah langsung (kompres WebP di browser) lalu simpan lewat setProductPhoto. */
function ProductPhotoField({ productId, name, initial }: { productId: string; name: string; initial: string | null }) {
  const router = useRouter();
  const [preview, setPreview] = useState<string | null>(initial);
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  async function upload(file: File) {
    setBusy(true);
    const local = URL.createObjectURL(file);
    try {
      const mediaId = await uploadPhoto(file, { kind: "PRODUCT", productId });
      const res = await setProductPhoto({ productId, mediaId });
      if (!res.ok) throw new Error(res.error);
      setPreview(local);
      toast.success("Foto produk tersimpan.");
      router.refresh();
    } catch (error) {
      URL.revokeObjectURL(local);
      toast.error(error instanceof Error ? error.message : "Gagal mengunggah foto.");
    } finally {
      setBusy(false);
    }
  }
  async function remove() {
    setBusy(true);
    const res = await setProductPhoto({ productId, mediaId: null });
    setBusy(false);
    if (!res.ok) return toast.error(res.error);
    setPreview(null);
    toast.success("Foto produk dihapus.");
    router.refresh();
  }
  return (
    <div className="flex items-center gap-4 rounded-md border p-3">
      <ProductThumb src={preview} alt={name} className="size-20" />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium">Foto Produk</p>
        <p className="text-[12px] text-muted-foreground">Tampil di toko, katalog, dan kasir.</p>
        <div className="mt-2 flex flex-wrap gap-2">
          <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => input.current?.click()}>
            {busy ? <Spinner /> : <ImageUpIcon aria-hidden />} {preview ? "Ganti Foto" : "Unggah Foto"}
          </Button>
          {preview ? (
            <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={remove}>
              Hapus
            </Button>
          ) : null}
        </div>
      </div>
      <input
        ref={input}
        type="file"
        accept="image/*"
        className="sr-only"
        aria-label="Pilih foto produk"
        data-testid="product-photo-input"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) void upload(file);
        }}
      />
    </div>
  );
}

// ── Penyesuaian stok (OWNER) ──

export function StockAdjustButton({ product }: { product: Pick<AdminProduct, "id" | "name" | "onHand" | "unit"> }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const form = useForm<StockAdjustInput, unknown, unknown>({ resolver: zodResolver(stockAdjustSchema), defaultValues: { productId: product.id, qty: "", note: "" } });
  async function onSubmit() {
    setServerError(null);
    const res = await adjustProductStock(form.getValues());
    if (!res.ok) {
      setServerError(res.error);
      applyServerErrors(form, res.fieldErrors);
      return;
    }
    toast.success(`Stok ${product.name} sekarang ${res.data.onHand} ${product.unit}.`);
    setOpen(false);
    form.reset({ productId: product.id, qty: "", note: "" });
    router.refresh();
  }
  return (
    <>
      <Button variant="ghost" size="icon-sm" aria-label={`Sesuaikan stok ${product.name}`} onClick={() => setOpen(true)}>
        <ScaleIcon />
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-sm">
          <form onSubmit={form.handleSubmit(onSubmit)} noValidate className="space-y-4">
            <DialogHeader>
              <DialogTitle>Sesuaikan Stok</DialogTitle>
              <DialogDescription>
                {product.name}: stok sekarang <strong className="tabular">{product.onHand}</strong> {product.unit}.
              </DialogDescription>
            </DialogHeader>
            <ServerError message={serverError} />
            <FieldGroup>
              <TextField form={form} name="qty" id="adj-qty" label="Selisih" inputMode="numeric" className="tabular" hint="Positif menambah, negatif mengurangi. Stok tidak bisa minus." />
              <TextField form={form} name="note" id="adj-note" label="Alasan" placeholder="Mis. stok awal, barang rusak" />
            </FieldGroup>
            <DialogFooter>
              <Button type="submit" disabled={form.formState.isSubmitting}>
                {form.formState.isSubmitting ? <Spinner /> : null}
                Simpan
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
