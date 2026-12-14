import { ShoppingBagIcon } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

// Dipisah dari cart-view supaya checkout tidak ikut memuat seluruh tampilan keranjang (anggaran JS, SPEC 14).

export function EmptyCart() {
  return (
    <div className="grid place-items-center rounded-md border border-dashed bg-card px-6 py-20 text-center">
      <ShoppingBagIcon className="size-7 text-muted-foreground" aria-hidden />
      <p className="mt-3 font-medium">Keranjang masih kosong</p>
      <p className="mt-1 max-w-sm text-sm text-muted-foreground">Cari part berdasarkan generasi Sirion kamu, lalu tambahkan ke keranjang.</p>
      <Button asChild className="mt-6">
        <Link href="/toko">Belanja Sparepart</Link>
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
