"use client";

import { BellOffIcon, BellRingIcon, SmartphoneIcon } from "lucide-react";
import { useEffect, useState, useTransition } from "react";
import { toast } from "sonner";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

type PushState =
  | { kind: "checking" }
  | { kind: "unsupported"; ios: boolean }
  | { kind: "denied" }
  | { kind: "off" }
  | { kind: "on"; endpoint: string };

const VAPID_PUBLIC_KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "";

function base64UrlToUint8(base64Url: string): Uint8Array<ArrayBuffer> {
  const padded = (base64Url + "===".slice((base64Url.length + 3) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(padded);
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

function isIos(): boolean {
  return /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}

async function detect(): Promise<PushState> {
  const supported = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
  if (!supported) return { kind: "unsupported", ios: isIos() };
  if (Notification.permission === "denied") return { kind: "denied" };
  const reg = await navigator.serviceWorker.register("/sw.js", { scope: "/" });
  const sub = await reg.pushManager.getSubscription();
  return sub ? { kind: "on", endpoint: sub.endpoint } : { kind: "off" };
}

export function PushSettings() {
  const [state, setState] = useState<PushState>({ kind: "checking" });
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    let alive = true;
    detect()
      .then((s) => alive && setState(s))
      .catch(() => alive && setState({ kind: "unsupported", ios: false }));
    return () => {
      alive = false;
    };
  }, []);

  function enable() {
    startTransition(async () => {
      try {
        const permission = await Notification.requestPermission();
        if (permission !== "granted") {
          setState(permission === "denied" ? { kind: "denied" } : { kind: "off" });
          toast.error("Izin notifikasi belum diberikan.");
          return;
        }
        const reg = await navigator.serviceWorker.ready;
        const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: base64UrlToUint8(VAPID_PUBLIC_KEY) });
        const res = await fetch("/api/push/subscribe", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(sub.toJSON()),
        });
        if (!res.ok) throw new Error("save");
        setState({ kind: "on", endpoint: sub.endpoint });
        toast.success("Notifikasi aktif di perangkat ini.");
      } catch {
        toast.error("Notifikasi gagal diaktifkan. Coba lagi.");
      }
    });
  }

  function disable() {
    startTransition(async () => {
      try {
        const reg = await navigator.serviceWorker.ready;
        const sub = await reg.pushManager.getSubscription();
        if (sub) {
          await fetch("/api/push/subscribe", {
            method: "DELETE",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ endpoint: sub.endpoint }),
          });
          await sub.unsubscribe();
        }
        setState({ kind: "off" });
        toast.success("Notifikasi dimatikan di perangkat ini.");
      } catch {
        toast.error("Gagal mematikan notifikasi. Coba lagi.");
      }
    });
  }

  if (!VAPID_PUBLIC_KEY) {
    return (
      <Alert>
        <BellOffIcon />
        <AlertTitle>Push belum disiapkan di server.</AlertTitle>
        <AlertDescription>
          Owner perlu mengisi kunci VAPID (jalankan <code>pnpm push:keys</code>, lalu isi variabelnya di Railway). Sampai itu, notifikasi
          tetap muncul di ikon lonceng.
        </AlertDescription>
      </Alert>
    );
  }

  if (state.kind === "checking") return <Skeleton className="h-24 w-full" />;

  if (state.kind === "unsupported") {
    return (
      <Alert>
        <SmartphoneIcon />
        <AlertTitle>{state.ios ? "Pasang dashboard ke Layar Utama dulu." : "Browser ini belum mendukung notifikasi push."}</AlertTitle>
        <AlertDescription>
          {state.ios
            ? "Di iPhone, notifikasi hanya jalan dari aplikasi yang dipasang. Ikuti langkah di bawah, lalu buka halaman ini dari ikon GBK Garage."
            : "Coba buka dashboard di Chrome, Edge, atau Firefox terbaru."}
        </AlertDescription>
      </Alert>
    );
  }

  if (state.kind === "denied") {
    return (
      <Alert variant="destructive">
        <BellOffIcon />
        <AlertTitle>Notifikasi diblokir di browser ini.</AlertTitle>
        <AlertDescription>Buka pengaturan situs di browser (ikon gembok di bilah alamat), izinkan Notifikasi, lalu muat ulang halaman.</AlertDescription>
      </Alert>
    );
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-card p-4">
      <div className="flex items-start gap-3">
        {state.kind === "on" ? <BellRingIcon className="mt-0.5 size-5 text-ok" aria-hidden /> : <BellOffIcon className="mt-0.5 size-5 text-muted-foreground" aria-hidden />}
        <div>
          <p className="text-sm font-medium">{state.kind === "on" ? "Notifikasi aktif di perangkat ini" : "Notifikasi belum aktif di perangkat ini"}</p>
          <p className="text-[13px] text-muted-foreground">Booking baru, bukti bayar, dan pesanan toko akan muncul walau dashboard ditutup.</p>
        </div>
      </div>
      {state.kind === "on" ? (
        <Button variant="outline" onClick={disable} disabled={isPending}>
          Matikan
        </Button>
      ) : (
        <Button onClick={enable} disabled={isPending}>
          Aktifkan notifikasi
        </Button>
      )}
    </div>
  );
}
