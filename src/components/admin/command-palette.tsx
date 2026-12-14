"use client";

import { CalendarPlusIcon, CarFrontIcon, FileSearchIcon, MoonIcon, SearchIcon, SunIcon } from "lucide-react";
import { toast } from "sonner";
import { resolveWoCode } from "@/modules/workorder/actions";
import { useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Kbd } from "@/components/ui/kbd";
import { can, type Role } from "@/lib/rbac";
import { navForRole } from "./nav";

// Command palette: navigasi, aksi cepat, ganti tema. Pencarian pelanggan/plat/nota ditambah per fase.
// Shortcut "g" lalu huruf (SPEC 7.11): g b = booking.

const GO_SHORTCUTS: Record<string, string> = { a: "/admin/analitik", b: "/admin/booking", c: "/admin/pelanggan", r: "/admin/pengingat", h: "/admin", u: "/admin/keuangan", k: "/admin/bengkel", m: "/admin/mekanik", n: "/admin/nota", o: "/admin/pesanan", p: "/admin/pembayaran", s: "/admin/kasir", t: "/admin/stok" };
const WO_CODE = /^W\d{4}-\d{1,4}$/i;

function isTyping(target: EventTarget | null) {
  return target instanceof HTMLElement && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName));
}

export function CommandPalette({ role }: { role: Role }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const router = useRouter();
  const { resolvedTheme, setTheme } = useTheme();
  const items = useMemo(() => navForRole(role), [role]);

  useEffect(() => {
    let goPressedAt = 0;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key.toLowerCase() === "k" && (event.metaKey || event.ctrlKey)) {
        event.preventDefault();
        setOpen((value) => !value);
        return;
      }
      if (event.metaKey || event.ctrlKey || event.altKey || isTyping(event.target)) return;
      const key = event.key.toLowerCase();
      if (key === "g") {
        goPressedAt = Date.now();
        return;
      }
      const href = GO_SHORTCUTS[key];
      if (href && Date.now() - goPressedAt < 1200 && items.some((item) => item.href === href)) {
        event.preventDefault();
        goPressedAt = 0;
        router.push(href);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [items, router]);

  function run(action: () => void | Promise<void>) {
    setOpen(false);
    setQuery("");
    void action();
  }

  return (
    <>
      <Button
        variant="outline"
        size="sm"
        className="w-9 justify-center px-0 text-muted-foreground sm:w-56 sm:justify-start sm:px-2.5"
        onClick={() => setOpen(true)}
        aria-label="Buka pencarian dan perintah"
      >
        <SearchIcon aria-hidden />
        <span className="hidden flex-1 text-left sm:inline">Cari atau jalankan…</span>
        <Kbd className="hidden sm:inline-flex">Ctrl K</Kbd>
      </Button>
      <CommandDialog
        open={open}
        onOpenChange={setOpen}
        title="Pencarian dan perintah"
        description="Ketik nama halaman atau perintah."
      >
        <Command>
          <CommandInput placeholder="Ketik nama halaman, perintah, atau kode WO…" value={query} onValueChange={setQuery} />
          <CommandList>
          <CommandEmpty>Tidak ada yang cocok.</CommandEmpty>
          {WO_CODE.test(query.trim()) ? (
            <CommandGroup heading="Work order">
              <CommandItem
                value={query}
                onSelect={() =>
                  run(async () => {
                    const res = await resolveWoCode(query.trim());
                    if (!res.ok) toast.error(res.error);
                    else router.push(role === "MEKANIK" ? `/admin/mekanik/wo/${res.data.id}` : `/admin/wo/${res.data.id}`);
                  })
                }
              >
                <FileSearchIcon aria-hidden />
                Buka {query.trim().toUpperCase()}
              </CommandItem>
            </CommandGroup>
          ) : null}
          <CommandGroup heading="Buka halaman">
            {items.map((item) => (
              <CommandItem
                key={item.href}
                value={`${item.label} ${item.keywords?.join(" ") ?? ""}`}
                onSelect={() => run(() => router.push(item.href))}
              >
                <item.icon aria-hidden />
                {item.label}
              </CommandItem>
            ))}
          </CommandGroup>
          {can(role, "booking.write") ? (
            <CommandGroup heading="Aksi cepat">
              <CommandItem value="booking baru buat jadwal telepon" onSelect={() => run(() => router.push("/admin/booking?baru=1"))}>
                <CalendarPlusIcon aria-hidden />
                Booking baru
              </CommandItem>
              {can(role, "wo.manage") ? (
                <CommandItem value="check-in walk-in mobil datang wo baru" onSelect={() => run(() => router.push("/admin/bengkel?checkin=1"))}>
                  <CarFrontIcon aria-hidden />
                  Check-in mobil datang
                </CommandItem>
              ) : null}
            </CommandGroup>
          ) : null}
          <CommandGroup heading="Tampilan">
            <CommandItem
              value="ganti tema gelap terang"
              onSelect={() => run(() => setTheme(resolvedTheme === "dark" ? "light" : "dark"))}
            >
              {resolvedTheme === "dark" ? <SunIcon aria-hidden /> : <MoonIcon aria-hidden />}
              {resolvedTheme === "dark" ? "Pakai tema terang" : "Pakai tema gelap"}
            </CommandItem>
          </CommandGroup>
          </CommandList>
        </Command>
      </CommandDialog>
    </>
  );
}
