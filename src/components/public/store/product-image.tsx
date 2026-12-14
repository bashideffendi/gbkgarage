import { cn } from "@/lib/utils";

// Dipisah dari product-card supaya keranjang/checkout tidak ikut memuat tombol tambah ke keranjang.
// <img> biasa: foto tidak dioptimasi server (unoptimized), jadi next/image hanya menambah JS (anggaran SPEC 14).

export function ProductImage({ src, alt, className, priority }: { src: string | null; alt: string; className?: string; priority?: boolean }) {
  return (
    <div className={cn("relative aspect-square overflow-hidden bg-white", className)}>
      {src ? (
        // Foto sudah WebP kecil (≤ 200 KB), jadi tidak perlu diproses ulang server (hemat RAM Railway).
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt={alt} loading={priority ? "eager" : "lazy"} fetchPriority={priority ? "high" : "auto"} decoding="async" className="absolute inset-0 size-full object-cover" />
      ) : (
        <div className="grid h-full place-items-center text-[13px] text-muted-foreground">Belum ada foto</div>
      )}
    </div>
  );
}
