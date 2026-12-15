"use client";

import { DownloadIcon, ShareIcon } from "lucide-react";
import { useEffect, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";

// Pasang dashboard sebagai aplikasi (PWA, D119). Chrome/Android memberi event beforeinstallprompt;
// Safari iPhone tidak, jadi di sana ditampilkan langkah "Tambah ke Layar Utama".

type InstallPromptEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };

let deferred: InstallPromptEvent | null = null;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

// Didaftarkan saat modul dimuat, karena event bisa muncul sebelum menu dibuka.
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferred = e as InstallPromptEvent;
    notify();
  });
  window.addEventListener("appinstalled", () => {
    deferred = null;
    notify();
  });
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

type Mode = "server" | "installed" | "ios" | "other";

function detectMode(): Mode {
  const standalone =
    window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
  if (standalone) return "installed";
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  return ios ? "ios" : "other";
}

/** Daftarkan service worker (push + syarat pasang di Chrome). Aman dipanggil berulang. */
export function useRegisterServiceWorker() {
  useEffect(() => {
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {});
  }, []);
}

export function InstallAppCard() {
  const prompt = useSyncExternalStore(subscribe, () => deferred, () => null);
  const mode = useSyncExternalStore(subscribe, detectMode, (): Mode => "server");

  if (mode === "server" || mode === "installed") return null;

  return (
    <div className="flex items-start gap-3 rounded-lg border bg-card p-3">
      <span className="grid size-9 shrink-0 place-items-center rounded-md bg-muted">
        <DownloadIcon className="size-4" aria-hidden />
      </span>
      <div className="min-w-0 flex-1 space-y-2">
        <div>
          <p className="text-sm font-medium">Pasang sebagai Aplikasi</p>
          <p className="text-[13px] text-muted-foreground">
            {prompt
              ? "Dashboard terbuka dari layar utama HP, layar penuh tanpa bilah browser."
              : mode === "ios"
                ? "Di Safari, ketuk ikon Bagikan lalu pilih Tambah ke Layar Utama."
                : "Buka menu browser (titik tiga), lalu pilih Instal aplikasi atau Tambahkan ke layar utama."}
          </p>
        </div>
        {prompt ? (
          <Button
            size="sm"
            onClick={async () => {
              await prompt.prompt();
              await prompt.userChoice.catch(() => null);
              deferred = null;
              notify();
            }}
          >
            <DownloadIcon aria-hidden /> Pasang
          </Button>
        ) : mode === "ios" ? (
          <p className="inline-flex items-center gap-1.5 text-[12px] text-muted-foreground">
            <ShareIcon className="size-3.5" aria-hidden /> Bagikan → Tambah ke Layar Utama
          </p>
        ) : null}
      </div>
    </div>
  );
}
