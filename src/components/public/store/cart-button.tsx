"use client";

import { ShoppingBagIcon } from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { useCartCount } from "./cart-store";

export function CartButton({ className }: { className?: string }) {
  const count = useCartCount();
  return (
    <Link
      href="/keranjang"
      aria-label={count > 0 ? `Keranjang, ${count} barang` : "Keranjang"}
      className={cn(
        "relative inline-flex size-10 items-center justify-center rounded-md border bg-card text-foreground transition-colors outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50",
        className,
      )}
    >
      <ShoppingBagIcon className="size-[18px]" aria-hidden />
      {count > 0 ? (
        <span className="absolute -top-1.5 -right-1.5 grid h-5 min-w-5 place-items-center rounded-full bg-primary px-1 text-[11px] font-semibold text-primary-foreground tabular">
          {count > 99 ? "99+" : count}
        </span>
      ) : null}
    </Link>
  );
}
