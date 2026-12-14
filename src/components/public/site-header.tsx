import Link from "next/link";
import { cn } from "@/lib/utils";
import { MobileNav } from "./mobile-nav";
import { CartButton } from "./store/cart-button";
import { WaButton } from "./wa-button";

export type NavItem = { href: string; label: string };

export const NAV_ITEMS: NavItem[] = [
  { href: "/booking", label: "Booking" },
  { href: "/#layanan", label: "Servis dan harga" },
  { href: "/toko", label: "Sparepart" },
  { href: "/#cara-kerja", label: "Cara kerja" },
  { href: "/#lokasi", label: "Lokasi" },
];

/** Wordmark sementara sampai logo GBK diterima (SPEC T3). */
export function Wordmark({ name, className }: { name: string; className?: string }) {
  return (
    <span className={cn("flex items-center gap-2.5", className)}>
      <span
        aria-hidden
        className="grid size-9 place-items-center rounded-[6px] bg-foreground text-[11px] font-extrabold tracking-[0.02em] text-background"
      >
        GBK
      </span>
      <span className="leading-none">
        <span className="block text-[15px] font-semibold tracking-[-0.01em]">{name}</span>
        <span className="mt-1 block text-[11px] font-medium text-muted-foreground">Spesialis Daihatsu Sirion</span>
      </span>
    </span>
  );
}

export function SiteHeader({ name, waLink }: { name: string; waLink: string | null }) {
  return (
    <header className="sticky top-0 z-40 border-b bg-background/95 backdrop-blur-[2px] supports-[backdrop-filter]:bg-background/90">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-6 px-4 sm:px-6">
        <Link href="/" aria-label={`${name}, ke beranda`} className="rounded-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
          <Wordmark name={name} />
        </Link>
        <nav aria-label="Navigasi utama" className="ml-4 hidden items-center gap-1 text-sm md:flex">
          {NAV_ITEMS.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="rounded-md px-3 py-2 font-medium text-muted-foreground transition-colors outline-none hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              {item.label}
            </Link>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-2">
          {waLink ? <WaButton href={waLink} variant="outline" className="hidden h-10 lg:inline-flex" /> : null}
          <CartButton />
          <MobileNav items={NAV_ITEMS} />
        </div>
      </div>
    </header>
  );
}
