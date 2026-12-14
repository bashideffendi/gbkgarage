"use client";

import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useMemo, useState } from "react";
import type { WaTemplateKey } from "@/modules/notify/templates";
import { WaSendDialog } from "../wa-send-dialog";
import { CheckInBookingDialog, type CheckInTarget, type MechanicOption } from "../wo/check-in-forms";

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

const CheckInContext = createContext<((target: CheckInTarget) => void) | null>(null);

/** null bila pengguna tidak boleh check-in (tidak ada daftar mekanik). */
export function useOpenCheckIn() {
  return useContext(CheckInContext);
}

export function BookingWaProvider({ children, mechanics }: { children: React.ReactNode; mechanics?: MechanicOption[] }) {
  const router = useRouter();
  const [target, setTarget] = useState<Target | null>(null);
  const [checkIn, setCheckIn] = useState<CheckInTarget | null>(null);
  const openCheckIn = useCallback((t: CheckInTarget) => setCheckIn(t), []);
  const open = useCallback((t: Target) => setTarget(t), []);
  const dialogTarget = useMemo(
    () => (target ? { templateKey: target.templateKey, entity: "booking" as const, entityId: target.bookingId } : null),
    [target],
  );
  return (
    <BookingWaContext.Provider value={open}>
      <CheckInContext.Provider value={mechanics ? openCheckIn : null}>{children}</CheckInContext.Provider>
      {mechanics ? <CheckInBookingDialog target={checkIn} mechanics={mechanics} onClose={() => setCheckIn(null)} /> : null}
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
