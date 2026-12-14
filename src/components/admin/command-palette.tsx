"use client";

import { CalendarPlusIcon, CarFrontIcon, FileSearchIcon, KeyboardIcon, MoonIcon, PackageIcon, ReceiptIcon, SearchIcon, ShoppingCartIcon, SunIcon, UserIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Command, CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Kbd, KbdGroup } from "@/components/ui/kbd";
import { Spinner } from "@/components/ui/spinner";
import { can, type Role } from "@/lib/rbac";
import { paletteSearch, type SearchHit } from "@/modules/search/actions";
import { resolveWoCode } from "@/modules/workorder/actions";
import { navForRole } from "./nav";

// Command palette (SPEC 7.11): navigasi, aksi cepat, pencarian pelanggan/plat/nota/produk, tema.
// Shortcut global: Ctrl/⌘ K palette, "?" lembar shortcut, "/" fokus pencarian halaman, "g" lalu huruf untuk pindah halaman.

export const GO_SHORTCUTS: Record<string, { href: string; label: string }> = {
  h: { href: "/admin", label: "Hari Ini" },
  b: { href: "/admin/booking", label: "Booking" },
  k: { href: "/admin/bengkel", label: "Bengkel (Kanban)" },
  m: { href: "/admin/mekanik", label: "Mode mekanik" },
  s: { href: "/admin/kasir", label: "Kasir" },
  n: { href: "/admin/nota", label: "Nota" },
  p: { href: "/admin/pembayaran", label: "Pembayaran" },
  o: { href: "/admin/pesanan", label: "Pesanan toko" },
  t: { href: "/admin/stok", label: "Stok" },
  c: { href: "/admin/pelanggan", label: "Pelanggan" },
  r: { href: "/admin/pengingat", label: "Pengingat" },
  u: { href: "/admin/keuangan", label: "Keuangan" },
  a: { href: "/admin/analitik", label: "Analitik" },
  i: { href: "/admin/tim", label: "Tim & absensi" },
  e: { href: "/admin/pengaturan", label: "Pengaturan" },
};
const WO_CODE = /^W\d{4}-\d{1,4}$/i;
const HIT_ICON = { Pelanggan: UserIcon, Kendaraan: CarFrontIcon, Nota: ReceiptIcon, Produk: PackageIcon } as const;

function isTyping(target: EventTarget | null) {
  return target instanceof HTMLElement && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName));
}

export function CommandPalette({ role }: { role: Role }) {
  const [open, setOpen] = useState(false);
  const [sheet, setSheet] = useState(false);
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [searching, setSearching] = useState(false);
  const seq = useRef(0);
  const router = useRouter();
  const { resolvedTheme, setTheme } = useTheme();
  const items = useMemo(() => navForRole(role), [role]);
  const allowed = useMemo(() => new Set(items.map((i) => i.href)), [items]);

  useEffect(() => {
    let goPressedAt = 0;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key.toLowerCase() === "k" && (event.metaKey || event.ctrlKey)) {
        event.preventDefault();
        setOpen((value) => !value);
        return;
      }
      if (event.metaKey || event.ctrlKey || event.altKey || isTyping(event.target)) return;
      if (document.querySelector("[role=dialog]")) return;
      if (event.key === "?") {
        event.preventDefault();
        setSheet(true);
        return;
      }
      if (event.key === "/") {
        event.preventDefault();
        const input = document.querySelector<HTMLInputElement>("[data-search-input]");
        if (input) input.focus();
        else setOpen(true);
        return;
      }
      const key = event.key.toLowerCase();
      if (key === "g") {
        goPressedAt = Date.now();
        return;
      }
      const target = GO_SHORTCUTS[key];
      if (target && Date.now() - goPressedAt < 1200 && allowed.has(target.href)) {
        event.preventDefault();
        goPressedAt = 0;
        router.push(target.href);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [allowed, router]);

  // Pencarian server dengan jeda 250 ms; hasil lama diabaikan kalau sudah ada ketikan baru.
  const searchable = (v: string) => v.trim().length >= 2 && !WO_CODE.test(v.trim()) && role !== "MEKANIK";
  function onQuery(v: string) {
    setQuery(v);
    if (searchable(v)) setSearching(true);
    else {
      setHits([]);
      setSearching(false);
    }
  }
  useEffect(() => {
    const q = query.trim();
    const id = ++seq.current;
    if (q.length < 2 || WO_CODE.test(q) || role === "MEKANIK") return;
    const timer = setTimeout(async () => {
      const res = await paletteSearch(q).catch(() => []);
      if (id !== seq.current) return;
      setHits(res);
      setSearching(false);
    }, 250);
    return () => clearTimeout(timer);
  }, [query, role]);

  function run(action: () => void | Promise<void>) {
    setOpen(false);
    onQuery("");
    void action();
  }

  const groups = ["Pelanggan", "Kendaraan", "Nota", "Produk"] as const;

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
      <CommandDialog open={open} onOpenChange={setOpen} title="Pencarian dan perintah" description="Cari pelanggan, plat, nota, produk, atau buka halaman.">
        <Command>
          <CommandInput placeholder={role === "MEKANIK" ? "Ketik nama halaman atau kode WO…" : "Cari pelanggan, plat, nota, produk, atau halaman…"} value={query} onValueChange={onQuery} />
          <CommandList>
            <CommandEmpty>{searching ? "Mencari…" : "Tidak ada yang cocok."}</CommandEmpty>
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
            {groups.map((g) => {
              const list = hits.filter((h) => h.group === g);
              if (list.length === 0) return null;
              const Icon = HIT_ICON[g];
              return (
                <CommandGroup key={g} heading={g}>
                  {list.map((h) => (
                    // Nilai diawali kueri supaya cmdk tidak menyaring ulang hasil server.
                    <CommandItem key={h.href + h.label} value={`${query} ${g} ${h.label} ${h.hint}`} onSelect={() => run(() => router.push(h.href))}>
                      <Icon aria-hidden />
                      <span className="min-w-0 flex-1 truncate">{h.label}</span>
                      <span className="truncate text-[12px] text-muted-foreground">{h.hint}</span>
                    </CommandItem>
                  ))}
                </CommandGroup>
              );
            })}
            {searching && hits.length === 0 && query.trim().length >= 2 ? (
              <div className="flex items-center gap-2 px-3 py-2 text-[13px] text-muted-foreground">
                <Spinner /> Mencari…
              </div>
            ) : null}
            <CommandGroup heading="Buka halaman">
              {items.map((item) => (
                <CommandItem key={item.href} value={`${item.label} ${item.keywords?.join(" ") ?? ""}`} onSelect={() => run(() => router.push(item.href))}>
                  <item.icon aria-hidden />
                  {item.label}
                </CommandItem>
              ))}
            </CommandGroup>
            <CommandGroup heading="Aksi cepat">
              {can(role, "booking.write") ? (
                <CommandItem value="booking baru buat jadwal telepon" onSelect={() => run(() => router.push("/admin/booking?baru=1"))}>
                  <CalendarPlusIcon aria-hidden />
                  Booking baru
                </CommandItem>
              ) : null}
              {can(role, "wo.manage") ? (
                <CommandItem value="check-in walk-in mobil datang wo baru" onSelect={() => run(() => router.push("/admin/bengkel?checkin=1"))}>
                  <CarFrontIcon aria-hidden />
                  Check-in mobil datang
                </CommandItem>
              ) : null}
              {can(role, "counter.sell") ? (
                <CommandItem value="kasir jual part penjualan langsung" onSelect={() => run(() => router.push("/admin/kasir"))}>
                  <ShoppingCartIcon aria-hidden />
                  Penjualan langsung (kasir)
                </CommandItem>
              ) : null}
              <CommandItem value="lembar shortcut bantuan keyboard pintasan" onSelect={() => run(() => setSheet(true))}>
                <KeyboardIcon aria-hidden />
                Lembar shortcut
              </CommandItem>
            </CommandGroup>
            <CommandGroup heading="Tampilan">
              <CommandItem value="ganti tema gelap terang" onSelect={() => run(() => setTheme(resolvedTheme === "dark" ? "light" : "dark"))}>
                {resolvedTheme === "dark" ? <SunIcon aria-hidden /> : <MoonIcon aria-hidden />}
                {resolvedTheme === "dark" ? "Pakai tema terang" : "Pakai tema gelap"}
              </CommandItem>
            </CommandGroup>
          </CommandList>
        </Command>
      </CommandDialog>
      <ShortcutSheet open={sheet} onOpenChange={setSheet} allowed={allowed} />
    </>
  );
}

function ShortcutSheet({ open, onOpenChange, allowed }: { open: boolean; onOpenChange: (v: boolean) => void; allowed: Set<string> }) {
  const general: Array<[React.ReactNode, string]> = [
    [
      <KbdGroup key="k">
        <Kbd>Ctrl</Kbd>
        <Kbd>K</Kbd>
      </KbdGroup>,
      "Cari & jalankan perintah",
    ],
    [<Kbd key="s">/</Kbd>, "Fokus ke kolom cari di halaman"],
    [<Kbd key="q">?</Kbd>, "Buka lembar ini"],
    [<Kbd key="e">Esc</Kbd>, "Tutup dialog"],
  ];
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Shortcut keyboard</DialogTitle>
          <DialogDescription>Di Mac, pakai ⌘ sebagai pengganti Ctrl.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-5 sm:grid-cols-2">
          <section aria-labelledby="sc-umum">
            <h3 id="sc-umum" className="mb-2 text-[13px] font-medium text-muted-foreground">
              Umum
            </h3>
            <dl className="space-y-2 text-sm">
              {general.map(([keys, label], i) => (
                <div key={i} className="flex items-center justify-between gap-3">
                  <dt>{label}</dt>
                  <dd>{keys}</dd>
                </div>
              ))}
            </dl>
            <h3 className="mt-4 mb-2 text-[13px] font-medium text-muted-foreground">Kasir</h3>
            <dl className="space-y-2 text-sm">
              <div className="flex items-center justify-between gap-3">
                <dt>Cari part</dt>
                <dd>
                  <Kbd>F2</Kbd>
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt>Tambah hasil teratas</dt>
                <dd>
                  <Kbd>Enter</Kbd>
                </dd>
              </div>
            </dl>
          </section>
          <section aria-labelledby="sc-pindah">
            <h3 id="sc-pindah" className="mb-2 text-[13px] font-medium text-muted-foreground">
              Pindah halaman: <Kbd>g</Kbd> lalu…
            </h3>
            <dl className="space-y-2 text-sm">
              {Object.entries(GO_SHORTCUTS)
                .filter(([, v]) => allowed.has(v.href))
                .map(([key, v]) => (
                  <div key={key} className="flex items-center justify-between gap-3">
                    <dt>{v.label}</dt>
                    <dd>
                      <KbdGroup>
                        <Kbd>g</Kbd>
                        <Kbd>{key}</Kbd>
                      </KbdGroup>
                    </dd>
                  </div>
                ))}
            </dl>
          </section>
        </div>
      </DialogContent>
    </Dialog>
  );
}
