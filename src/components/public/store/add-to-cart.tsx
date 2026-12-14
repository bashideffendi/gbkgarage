"use client";

import { CheckIcon, MinusIcon, PlusIcon, ShoppingBagIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { MAX_QTY_PER_LINE } from "@/modules/order/service";
import { cart, useCartLines } from "./cart-store";

function useAdd(productId: string, name: string) {
  const router = useRouter();
  return (qty: number) => {
    cart.add(productId, qty);
    toast.success(`${name} masuk keranjang.`, {
      action: { label: "Lihat keranjang", onClick: () => router.push("/keranjang") },
    });
  };
}

/** Tombol kecil di kartu produk. */
export function QuickAddButton({ productId, name, soldOut }: { productId: string; name: string; soldOut: boolean }) {
  const add = useAdd(productId, name);
  const inCart = useCartLines().some((l) => l.productId === productId);
  return (
    <Button
      type="button"
      size="sm"
      variant={inCart ? "secondary" : "outline"}
      disabled={soldOut}
      onClick={() => add(1)}
      aria-label={soldOut ? `${name} habis` : `Tambah ${name} ke keranjang`}
      className="h-9 w-full"
    >
      {soldOut ? (
        "Habis"
      ) : inCart ? (
        <>
          <CheckIcon aria-hidden /> Di Keranjang
        </>
      ) : (
        <>
          <PlusIcon aria-hidden /> Keranjang
        </>
      )}
    </Button>
  );
}

/** Pemilih jumlah + tombol utama di halaman detail produk. */
export function AddToCartPanel({ productId, name, soldOut, unit }: { productId: string; name: string; soldOut: boolean; unit: string }) {
  const [qty, setQty] = useState(1);
  const add = useAdd(productId, name);
  return (
    <div className="flex flex-wrap items-center gap-3">
      <div className={cn("inline-flex h-11 items-center rounded-md border bg-card", soldOut && "opacity-50")}>
        <button
          type="button"
          aria-label="Kurangi jumlah"
          disabled={soldOut || qty <= 1}
          onClick={() => setQty((q) => Math.max(1, q - 1))}
          className="grid h-full w-11 place-items-center rounded-l-md outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:text-muted-foreground"
        >
          <MinusIcon className="size-4" aria-hidden />
        </button>
        <output aria-live="polite" aria-label="Jumlah" className="w-12 text-center font-semibold tabular">
          {qty}
        </output>
        <button
          type="button"
          aria-label="Tambah jumlah"
          disabled={soldOut || qty >= MAX_QTY_PER_LINE}
          onClick={() => setQty((q) => Math.min(MAX_QTY_PER_LINE, q + 1))}
          className="grid h-full w-11 place-items-center rounded-r-md outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:text-muted-foreground"
        >
          <PlusIcon className="size-4" aria-hidden />
        </button>
      </div>
      <Button type="button" size="lg" disabled={soldOut} onClick={() => add(qty)} className="h-11 flex-1 px-5 text-[15px] sm:flex-none">
        <ShoppingBagIcon aria-hidden />
        {soldOut ? "Stok habis" : "Tambah ke keranjang"}
      </Button>
      <span className="sr-only">Satuan: {unit}</span>
    </div>
  );
}
