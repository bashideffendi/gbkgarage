"use client";

import { ArrowRightIcon, MinusIcon, PlusIcon, ShoppingBagIcon, Trash2Icon } from "lucide-react";
import Link from "next/link";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusChip } from "@/components/ui/status-chip";
import { STOCK_STATUS_LABEL } from "@/lib/labels";
import { formatRupiah } from "@/lib/money";
import { MAX_QTY_PER_LINE } from "@/modules/order/service";
import { cart } from "./cart-store";
import { ProductImage, STOCK_TONE } from "./product-card";
import { useCartProducts, type CartRow } from "./use-cart-products";

export function CartView() {
  const { rows, subtotal, itemCount, blocked, loading, error, empty } = useCartProducts();

  if (empty) return <EmptyCart />;
  if (loading) return <CartSkeleton />;

  return (
    <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-10">
      <div>
        {error ? (
          <Alert variant="destructive" className="mb-4">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : null}
        <ul className="divide-y rounded-md border bg-card">
          {rows.map((row) => (
            <CartRowItem key={row.productId} row={row} />
          ))}
        </ul>
        <Link href="/toko" className="mt-4 inline-block text-sm font-medium text-primary underline-offset-4 hover:underline">
          Lanjut belanja
        </Link>
      </div>

      <aside className="lg:sticky lg:top-24 lg:self-start">
        <div className="rounded-md border bg-card p-5">
          <h2 className="font-semibold">Ringkasan</h2>
          <dl className="mt-4 space-y-2 text-sm">
            <div className="flex justify-between gap-4">
              <dt className="text-muted-foreground">Harga barang ({itemCount})</dt>
              <dd className="font-medium tabular">{formatRupiah(subtotal)}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-muted-foreground">Ongkir</dt>
              <dd className="text-right text-muted-foreground">Dipilih saat checkout</dd>
            </div>
          </dl>
          <div className="mt-4 flex items-baseline justify-between gap-4 border-t pt-4">
            <span className="font-semibold">Subtotal</span>
            <span className="text-[20px] font-semibold tabular">{formatRupiah(subtotal)}</span>
          </div>
          {blocked ? (
            <p className="mt-4 text-[13px] text-attention">Hapus barang yang habis atau tidak dijual lagi untuk melanjutkan.</p>
          ) : null}
          <Button asChild={!blocked && itemCount > 0} size="lg" disabled={blocked || itemCount === 0} className="mt-5 h-11 w-full text-[15px]">
            {blocked || itemCount === 0 ? (
              <span>Lanjut ke checkout</span>
            ) : (
              <Link href="/checkout">
                Lanjut ke checkout <ArrowRightIcon aria-hidden />
              </Link>
            )}
          </Button>
        </div>
      </aside>
    </div>
  );
}

function CartRowItem({ row }: { row: CartRow }) {
  const p = row.product;
  if (!p) {
    return (
      <li className="flex items-center justify-between gap-4 px-4 py-4">
        <p className="text-sm text-muted-foreground">Produk ini sudah tidak dijual.</p>
        <Button type="button" variant="ghost" size="sm" onClick={() => cart.remove(row.productId)}>
          <Trash2Icon aria-hidden /> Hapus
        </Button>
      </li>
    );
  }
  return (
    <li className="flex gap-4 px-4 py-4">
      <Link href={`/toko/p/${p.slug}`} className="w-20 shrink-0 sm:w-24">
        <ProductImage src={p.imageUrl} alt={p.name} className="rounded-sm border" />
      </Link>
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div className="flex items-start justify-between gap-3">
          <Link href={`/toko/p/${p.slug}`} className="min-w-0 text-sm leading-snug font-semibold hover:underline sm:text-[15px]">
            {p.name}
          </Link>
          <p className="shrink-0 font-semibold tabular">{formatRupiah(p.price * row.qty)}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-[13px] text-muted-foreground">
          <span className="tabular">
            {formatRupiah(p.price)} / {p.unit}
          </span>
          {p.stock !== "IN_STOCK" ? <StatusChip tone={STOCK_TONE[p.stock]}>{STOCK_STATUS_LABEL[p.stock]}</StatusChip> : null}
        </div>
        <div className="mt-auto flex items-center justify-between gap-3">
          <div className="inline-flex h-9 items-center rounded-md border">
            <button
              type="button"
              aria-label={`Kurangi jumlah ${p.name}`}
              onClick={() => cart.setQty(p.id, row.qty - 1)}
              className="grid h-full w-9 place-items-center rounded-l-md outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              <MinusIcon className="size-3.5" aria-hidden />
            </button>
            <span className="w-9 text-center text-sm font-semibold tabular">{row.qty}</span>
            <button
              type="button"
              aria-label={`Tambah jumlah ${p.name}`}
              disabled={row.qty >= MAX_QTY_PER_LINE || p.stock === "OUT"}
              onClick={() => cart.setQty(p.id, row.qty + 1)}
              className="grid h-full w-9 place-items-center rounded-r-md outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 disabled:text-muted-foreground"
            >
              <PlusIcon className="size-3.5" aria-hidden />
            </button>
          </div>
          <Button type="button" variant="ghost" size="sm" onClick={() => cart.remove(p.id)} aria-label={`Hapus ${p.name} dari keranjang`}>
            <Trash2Icon aria-hidden /> Hapus
          </Button>
        </div>
      </div>
    </li>
  );
}

export function EmptyCart() {
  return (
    <div className="grid place-items-center rounded-md border border-dashed bg-card px-6 py-20 text-center">
      <ShoppingBagIcon className="size-7 text-muted-foreground" aria-hidden />
      <p className="mt-3 font-medium">Keranjang masih kosong</p>
      <p className="mt-1 max-w-sm text-sm text-muted-foreground">Cari part berdasarkan generasi Sirion kamu, lalu tambahkan ke keranjang.</p>
      <Button asChild className="mt-6">
        <Link href="/toko">Belanja sparepart</Link>
      </Button>
    </div>
  );
}

export function CartSkeleton() {
  return (
    <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-10" aria-busy="true" aria-label="Memuat keranjang">
      <div className="divide-y rounded-md border bg-card">
        {[0, 1].map((i) => (
          <div key={i} className="flex gap-4 px-4 py-4">
            <Skeleton className="size-20 shrink-0 sm:size-24" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-4 w-2/3" />
              <Skeleton className="h-3 w-1/3" />
              <Skeleton className="mt-4 h-8 w-28" />
            </div>
          </div>
        ))}
      </div>
      <Skeleton className="h-56 w-full" />
    </div>
  );
}
