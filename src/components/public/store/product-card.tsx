import Image from "next/image";
import Link from "next/link";
import { StatusChip } from "@/components/ui/status-chip";
import { STOCK_STATUS_LABEL } from "@/lib/labels";
import { formatRupiah } from "@/lib/money";
import { cn } from "@/lib/utils";
import type { StockState, StoreProduct } from "@/modules/catalog/store-queries";
import { QuickAddButton } from "./add-to-cart";

export const STOCK_TONE: Record<StockState, "ok" | "attention" | "neutral"> = {
  IN_STOCK: "ok",
  LOW: "attention",
  OUT: "neutral",
};

export function ProductImage({ src, alt, className, priority }: { src: string | null; alt: string; className?: string; priority?: boolean }) {
  return (
    <div className={cn("relative aspect-square overflow-hidden bg-white", className)}>
      {src ? (
        // Foto sudah WebP kecil (≤ 200 KB), jadi tidak perlu diproses ulang server (hemat RAM Railway).
        <Image src={src} alt={alt} fill unoptimized priority={priority} sizes="(min-width: 1024px) 25vw, 50vw" className="object-cover" />
      ) : (
        <div className="grid h-full place-items-center text-[13px] text-muted-foreground">Belum ada foto</div>
      )}
    </div>
  );
}

export function ProductCard({ product, compatibility }: { product: StoreProduct; compatibility: string }) {
  const soldOut = product.stock === "OUT";
  return (
    <article className="group flex w-full min-w-0 flex-col overflow-hidden rounded-md border bg-card transition-colors hover:border-foreground/25">
      <Link
        href={`/toko/p/${product.slug}`}
        className="flex flex-1 flex-col outline-none focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset"
      >
        <ProductImage src={product.imageUrl} alt={product.name} className={cn("border-b", soldOut && "opacity-60")} />
        <div className="flex flex-1 flex-col gap-1.5 p-3 sm:p-4">
          <p className="text-xs text-muted-foreground">{product.categoryName}</p>
          <h3 className="line-clamp-2 text-sm leading-snug font-semibold text-pretty sm:text-[15px]">{product.name}</h3>
          <p className="line-clamp-1 text-xs text-muted-foreground">{compatibility}</p>
          <div className="mt-auto flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5 pt-2">
            <p className="font-semibold tabular">{formatRupiah(product.price)}</p>
            <StatusChip tone={STOCK_TONE[product.stock]}>{STOCK_STATUS_LABEL[product.stock]}</StatusChip>
          </div>
        </div>
      </Link>
      <div className="px-3 pb-3 sm:px-4 sm:pb-4">
        <QuickAddButton productId={product.id} name={product.name} soldOut={soldOut} />
      </div>
    </article>
  );
}
