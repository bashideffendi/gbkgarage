"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";

/**
 * Polling versi data (SPEC 13). Kalau versi berubah, halaman di-refresh (server component diambil ulang).
 * Berhenti saat tab tidak terlihat, lalu langsung cek saat terlihat lagi.
 */
export function usePollRefresh(url: string | null, intervalMs: number) {
  const router = useRouter();
  const version = useRef<string | null>(null);

  useEffect(() => {
    if (!url) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let stopped = false;

    async function tick() {
      if (stopped) return;
      if (document.visibilityState === "visible") {
        try {
          const res = await fetch(url!, { cache: "no-store" });
          if (res.ok) {
            const { v } = (await res.json()) as { v: string | null };
            if (version.current !== null && v !== version.current) router.refresh();
            version.current = v;
          }
        } catch {
          // Sinyal putus: coba lagi di putaran berikutnya.
        }
      }
      timer = setTimeout(tick, intervalMs);
    }

    function onVisible() {
      if (document.visibilityState === "visible") {
        clearTimeout(timer);
        void tick();
      }
    }

    void tick();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      stopped = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [url, intervalMs, router]);
}
