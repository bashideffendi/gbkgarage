"use client";

import { MenuIcon, XIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { NavItem } from "./site-header";

/**
 * Menu HP tanpa Radix: panel sederhana di bawah header. Sengaja ringan supaya JS awal halaman publik
 * tetap di bawah anggaran 200 KB gzip (SPEC 14). Tutup dengan Escape, klik di luar, atau saat pindah halaman.
 */
export function MobileNav({ items }: { items: NavItem[] }) {
  const [open, setOpen] = useState(false);
  const [openedAt, setOpenedAt] = useState<string | null>(null);
  const pathname = usePathname();
  const root = useRef<HTMLDivElement>(null);
  // Pindah halaman → menu dianggap tertutup tanpa setState di effect.
  const visible = open && openedAt === pathname;

  useEffect(() => {
    if (!visible) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    const onClick = (e: MouseEvent) => !root.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener("keydown", onKey);
    document.addEventListener("click", onClick);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("click", onClick);
    };
  }, [visible]);

  return (
    <div ref={root} className="md:hidden">
      <button
        type="button"
        aria-label={visible ? "Tutup menu" : "Buka menu"}
        aria-expanded={visible}
        aria-controls="mobile-nav"
        onClick={() => {
          setOpen(!visible);
          setOpenedAt(pathname);
        }}
        className="inline-flex size-10 items-center justify-center rounded-md border bg-card outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        {visible ? <XIcon className="size-[18px]" aria-hidden /> : <MenuIcon className="size-[18px]" aria-hidden />}
      </button>
      {visible ? (
        <nav id="mobile-nav" aria-label="Menu" className="absolute inset-x-0 top-full z-40 flex flex-col border-b bg-card px-2 py-2 shadow-md">
          {items.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setOpen(false)}
              aria-current={pathname === item.href ? "page" : undefined}
              className="rounded-md px-3 py-3 text-[15px] font-medium outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 aria-[current=page]:text-primary"
            >
              {item.label}
            </Link>
          ))}
        </nav>
      ) : null}
    </div>
  );
}
