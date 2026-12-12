"use client";

import { MoonIcon, SearchIcon, SunIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import { useEffect, useState } from "react";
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
import type { Role } from "@/lib/rbac";
import { navForRole } from "./nav";

// Kerangka command palette (F0): navigasi + ganti tema. Aksi cepat dan pencarian ditambah per fase.

export function CommandPalette({ role }: { role: Role }) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const { resolvedTheme, setTheme } = useTheme();
  const items = navForRole(role);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key.toLowerCase() === "k" && (event.metaKey || event.ctrlKey)) {
        event.preventDefault();
        setOpen((value) => !value);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  function run(action: () => void) {
    setOpen(false);
    action();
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
          <CommandInput placeholder="Ketik nama halaman atau perintah…" />
          <CommandList>
          <CommandEmpty>Tidak ada yang cocok.</CommandEmpty>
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
