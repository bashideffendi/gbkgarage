"use client";

import { BellIcon, LayoutGridIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import type { Role } from "@/lib/rbac";
import { cn } from "@/lib/utils";
import { InstallAppCard, useRegisterServiceWorker } from "./install-app";
import { isNavActive, mobileTabsForRole, navGroupsForRole, type NavItem } from "./nav";

// Navigasi ala aplikasi di HP (D119): tab bar bawah untuk halaman utama, tab "Menu" membuka
// lembar berisi halaman lain, pengaturan notifikasi, dan ajakan pasang aplikasi.
// Di layar ≥ 768 px tidak tampil; sidebar yang dipakai.

/** Selalu ada di Menu untuk semua peran: notifikasi HP dan PWA berjalan beriringan (SPEC 8). */
const ACCOUNT_GROUP: { id: string; label: string; items: NavItem[] } = {
  id: "akun",
  label: "Akun",
  items: [{ href: "/admin/notifikasi", label: "Notifikasi", icon: BellIcon, permission: "dashboard.view" }],
};

const TAB_CLASS =
  "group flex h-full w-full select-none flex-col items-center justify-center gap-0.5 text-[11px] font-medium text-muted-foreground outline-none [-webkit-tap-highlight-color:transparent] focus-visible:text-foreground aria-[current=page]:text-foreground";
const PILL_CLASS =
  "flex h-7 w-14 items-center justify-center rounded-full transition-[background-color,transform] duration-150 group-active:scale-90 group-aria-[current=page]:bg-foreground/[0.08] [&>svg]:size-[22px] group-aria-[current=page]:[&>svg]:stroke-[2.25]";

export function MobileTabBar({ role }: { role: Role }) {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  useRegisterServiceWorker();

  const tabs = mobileTabsForRole(role);
  const tabHrefs = new Set(tabs.map((t) => t.href));
  const moreGroups = [
    ...navGroupsForRole(role)
      .map((g) => ({ ...g, items: g.items.filter((i) => !tabHrefs.has(i.href)) }))
      .filter((g) => g.items.length > 0),
    ACCOUNT_GROUP,
  ];
  const moreActive = moreGroups.some((g) => g.items.some((i) => isNavActive(pathname, i.href)));

  return (
    <>
      <nav
        data-admin-chrome
        data-mobile-tabbar
        aria-label="Menu utama"
        className="fixed inset-x-0 bottom-0 z-30 border-t bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden"
      >
        <ul className="mx-auto flex h-16 max-w-lg px-1">
          {tabs.map((tab) => (
            <li key={tab.href} className="flex-1">
              <TabLink item={tab} active={isNavActive(pathname, tab.href)} />
            </li>
          ))}
          <li className="flex-1">
            <button
              type="button"
              className={TAB_CLASS}
              aria-current={moreActive ? "page" : undefined}
              aria-haspopup="dialog"
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen(true)}
            >
              <span className={PILL_CLASS}>
                <LayoutGridIcon aria-hidden />
              </span>
              Menu
            </button>
          </li>
        </ul>
      </nav>

      <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
        <SheetContent
          side="bottom"
          className="max-h-[85svh] gap-2 overflow-y-auto rounded-t-2xl pb-[calc(1.25rem+env(safe-area-inset-bottom))] md:hidden"
        >
          <div aria-hidden className="mx-auto mt-2 h-1 w-10 rounded-full bg-muted-foreground/25" />
          <SheetHeader className="pt-1 pb-0">
            <SheetTitle>Menu</SheetTitle>
            <SheetDescription className="sr-only">Semua halaman dashboard yang tidak ada di tab bawah.</SheetDescription>
          </SheetHeader>
          <div className="space-y-5 px-4">
            {moreGroups.map((group) => (
              <section key={group.id} aria-labelledby={`menu-${group.id}`}>
                <h2 id={`menu-${group.id}`} className="mb-1.5 text-[12px] font-medium text-muted-foreground">
                  {group.label}
                </h2>
                <ul className="grid grid-cols-4 gap-1">
                  {group.items.map((item) => {
                    const active = isNavActive(pathname, item.href);
                    return (
                      <li key={item.href}>
                        <Link
                          href={item.href}
                          onClick={() => setMenuOpen(false)}
                          aria-current={active ? "page" : undefined}
                          className="group flex select-none flex-col items-center gap-1.5 rounded-lg px-0.5 py-2 text-center text-[11.5px] leading-tight text-foreground/80 outline-none [-webkit-tap-highlight-color:transparent] focus-visible:bg-muted aria-[current=page]:font-medium aria-[current=page]:text-foreground"
                        >
                          <span className="grid size-12 place-items-center rounded-2xl bg-muted transition-transform duration-150 group-active:scale-90 group-aria-[current=page]:bg-foreground group-aria-[current=page]:text-background">
                            <item.icon className="size-[22px]" aria-hidden />
                          </span>
                          {item.shortLabel ?? item.label}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
            <InstallAppCard />
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}

function TabLink({ item, active }: { item: NavItem; active: boolean }) {
  return (
    <Link href={item.href} className={cn(TAB_CLASS)} aria-current={active ? "page" : undefined}>
      <span className={PILL_CLASS}>
        <item.icon aria-hidden />
      </span>
      {item.shortLabel ?? item.label}
    </Link>
  );
}
