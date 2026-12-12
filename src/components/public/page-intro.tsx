import Link from "next/link";
import { ChevronRightIcon } from "lucide-react";

export function Breadcrumbs({ items }: { items: Array<{ href?: string; label: string }> }) {
  return (
    <nav aria-label="Lokasi halaman" className="text-[13px] text-muted-foreground">
      <ol className="flex flex-wrap items-center gap-1">
        {items.map((item, i) => (
          <li key={item.label} className="flex items-center gap-1">
            {i > 0 ? <ChevronRightIcon className="size-3.5" aria-hidden /> : null}
            {item.href ? (
              <Link href={item.href} className="rounded-sm outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50">
                {item.label}
              </Link>
            ) : (
              <span aria-current="page" className="text-foreground">
                {item.label}
              </span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}

/** Judul halaman publik selain beranda. */
export function PageIntro({ title, description, children }: { title: string; description?: string; children?: React.ReactNode }) {
  return (
    <div className="max-w-2xl">
      <h1 className="text-[28px] leading-tight font-semibold tracking-[-0.02em] text-balance sm:text-[36px]">{title}</h1>
      {description ? <p className="mt-3 text-pretty text-muted-foreground">{description}</p> : null}
      {children}
    </div>
  );
}
