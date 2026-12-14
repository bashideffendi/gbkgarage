import { PackageIcon } from "lucide-react";
import { cn } from "@/lib/utils";

/** Thumbnail produk persegi untuk tabel dashboard. Tanpa foto → ikon netral. */
export function ProductThumb({ src, alt, className }: { src: string | null | undefined; alt: string; className?: string }) {
  return (
    <span className={cn("relative flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-sm border bg-muted", className)}>
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt={alt} loading="lazy" decoding="async" className="size-full object-cover" />
      ) : (
        <PackageIcon className="size-4 text-muted-foreground/70" aria-hidden />
      )}
    </span>
  );
}
