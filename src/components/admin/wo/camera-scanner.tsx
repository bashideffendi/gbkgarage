"use client";

import type { IScannerControls } from "@zxing/browser";
import { CameraOffIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";

/**
 * Kelas lembar bawah untuk layar scan: penuh di HP, di layar lebar jadi panel tengah selebar HP
 * supaya pratinjau kamera tidak memenuhi seluruh layar laptop.
 */
export const SCAN_SHEET_CLASS = "max-h-[92svh] overflow-y-auto sm:mx-auto sm:max-w-md sm:rounded-t-xl sm:border-x";

/**
 * Scan QR/barcode dengan kamera belakang HP (@zxing/browser, dimuat saat dibuka saja).
 * Memanggil onResult sekali per kode yang berbeda.
 */
export function CameraScanner({ onResult, paused }: { onResult: (text: string) => void; paused?: boolean }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const handler = useRef(onResult);
  const pausedRef = useRef(paused);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    handler.current = onResult;
    pausedRef.current = paused;
  });

  useEffect(() => {
    let controls: IScannerControls | null = null;
    let cancelled = false;
    let last = "";
    (async () => {
      try {
        const { BrowserMultiFormatReader } = await import("@zxing/browser");
        const reader = new BrowserMultiFormatReader(undefined, { delayBetweenScanAttempts: 250 });
        if (!videoRef.current || cancelled) return;
        controls = await reader.decodeFromConstraints({ video: { facingMode: { ideal: "environment" } }, audio: false }, videoRef.current, (result) => {
          if (!result || pausedRef.current) return;
          const text = result.getText();
          if (text === last) return;
          last = text;
          if ("vibrate" in navigator) navigator.vibrate?.(60);
          handler.current(text);
          // Kode yang sama boleh dipindai lagi setelah 3 detik.
          setTimeout(() => {
            if (last === text) last = "";
          }, 3000);
        });
        if (cancelled) controls.stop();
      } catch (e) {
        const name = e instanceof Error ? e.name : "";
        setError(
          name === "NotAllowedError"
            ? "Izin kamera ditolak. Buka pengaturan browser dan izinkan kamera untuk situs ini."
            : "Kamera tidak bisa dibuka di perangkat ini. Ketik kodenya di bawah.",
        );
      }
    })();
    return () => {
      cancelled = true;
      controls?.stop();
    };
  }, []);

  if (error) {
    return (
      <div role="alert" className="flex aspect-[4/3] flex-col items-center justify-center gap-2 rounded-md border border-dashed p-4 text-center text-sm text-muted-foreground">
        <CameraOffIcon className="size-6" aria-hidden />
        {error}
      </div>
    );
  }
  return (
    <div className="relative aspect-[4/3] overflow-hidden rounded-md bg-black">
      <video ref={videoRef} className="size-full object-cover" muted playsInline aria-label="Pratinjau kamera" />
      <div aria-hidden className="pointer-events-none absolute inset-[18%] rounded-md border-2 border-white/80" />
    </div>
  );
}
