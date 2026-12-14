"use client";

import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useMemo, useState } from "react";
import type { WaTemplateKey } from "@/modules/notify/templates";
import { WaSendDialog } from "../wa-send-dialog";

// Satu dialog WA untuk seluruh halaman booking. Baris booking bisa berpindah seksi (mis. setelah dikonfirmasi),
// jadi dialog tidak boleh ikut ter-unmount bersama barisnya.

const WA_TITLE: Partial<Record<WaTemplateKey, string>> = {
  booking_confirmed: "Kirim WA konfirmasi",
  booking_rescheduled: "Kirim WA jadwal baru",
  booking_cancelled: "Kirim WA pembatalan",
  booking_reminder: "Kirim WA pengingat",
};

type Target = { bookingId: string; templateKey: WaTemplateKey };

const BookingWaContext = createContext<(target: Target) => void>(() => {});

export function useOpenBookingWa() {
  return useContext(BookingWaContext);
}

export function BookingWaProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [target, setTarget] = useState<Target | null>(null);
  const open = useCallback((t: Target) => setTarget(t), []);
  const dialogTarget = useMemo(
    () => (target ? { templateKey: target.templateKey, entity: "booking" as const, entityId: target.bookingId } : null),
    [target],
  );
  return (
    <BookingWaContext.Provider value={open}>
      {children}
      <WaSendDialog
        target={dialogTarget}
        title={target ? (WA_TITLE[target.templateKey] ?? "Kirim WA") : "Kirim WA"}
        open={target !== null}
        onOpenChange={(value) => {
          if (!value) setTarget(null);
        }}
        onSent={() => router.refresh()}
      />
    </BookingWaContext.Provider>
  );
}
