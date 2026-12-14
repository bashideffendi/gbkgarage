"use client";

import { useEffect, useState } from "react";
import type { ClientSlot } from "@/components/public/booking/slot-grid";
import { loadDaySlots } from "@/modules/booking/actions";

export type DaySlotsState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "error"; error: string }
  | { status: "ready"; closed: boolean; closedReason: string | null; slots: ClientSlot[] };

type Loaded = Exclude<DaySlotsState, { status: "idle" } | { status: "loading" }>;

/** Slot satu tanggal dari server (admin boleh memilih slot yang sudah dekat). */
export function useDaySlots(date: string, opts: { enabled: boolean; excludeBookingId?: string; reloadKey?: number }): DaySlotsState {
  const requestKey = opts.enabled && date ? `${date}|${opts.excludeBookingId ?? ""}|${opts.reloadKey ?? 0}` : null;
  const [loaded, setLoaded] = useState<{ key: string; state: Loaded } | null>(null);

  useEffect(() => {
    if (!requestKey) return;
    let cancelled = false;
    loadDaySlots({ date, excludeBookingId: opts.excludeBookingId }).then((result) => {
      if (cancelled) return;
      const state: Loaded = !result.ok
        ? { status: "error", error: result.error }
        : !result.data
          ? { status: "error", error: "Jadwal booking belum diatur di Pengaturan." }
          : {
              status: "ready",
              closed: result.data.closed,
              closedReason: result.data.closedReason,
              slots: result.data.slots.map((s) => ({ time: s.time, state: s.state, remaining: s.remaining })),
            };
      setLoaded({ key: requestKey, state });
    });
    return () => {
      cancelled = true;
    };
    // requestKey sudah mencakup date dan excludeBookingId.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requestKey]);

  if (!requestKey) return { status: "idle" };
  return loaded?.key === requestKey ? loaded.state : { status: "loading" };
}
