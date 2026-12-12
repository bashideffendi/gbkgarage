import { WrenchIcon } from "lucide-react";
import Link from "next/link";
import { WaButton } from "./wa-button";

const NAV = [
  { href: "#cara-kerja", label: "Cara kerja" },
  { href: "#layanan", label: "Layanan" },
  { href: "#lokasi", label: "Lokasi" },
];

export function Wordmark({ name }: { name: string }) {
  return (
    <span className="flex items-center gap-2 font-semibold tracking-tight">
      <span className="grid size-7 place-items-center rounded-sm bg-primary text-primary-foreground">
        <WrenchIcon className="size-4" aria-hidden />
      </span>
      {name}
    </span>
  );
}

export function SiteHeader({ name, waLink }: { name: string; waLink: string | null }) {
  return (
    <header className="sticky top-0 z-40 border-b bg-background">
      <div className="mx-auto flex h-14 max-w-6xl items-center gap-8 px-4 sm:px-6">
        <Link href="/" aria-label={`${name}, ke beranda`} className="rounded-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
          <Wordmark name={name} />
        </Link>
        <nav aria-label="Navigasi utama" className="hidden items-center gap-6 text-sm text-muted-foreground sm:flex">
          {NAV.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="rounded-sm transition-colors outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              {item.label}
            </a>
          ))}
        </nav>
        {waLink ? <WaButton href={waLink} variant="outline" className="ml-auto hidden h-9 sm:inline-flex" /> : null}
      </div>
    </header>
  );
}
