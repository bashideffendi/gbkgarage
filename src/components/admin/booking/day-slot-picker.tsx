"use client";

import { SlotGrid } from "@/components/public/booking/slot-grid";
import { Skeleton } from "@/components/ui/skeleton";
import type { DaySlotsState } from "./use-day-slots";

export function DaySlotPicker({ state, value, onChange }: { state: DaySlotsState; value: string; onChange: (time: string) => void }) {
  if (state.status === "idle") return <p className="text-sm text-muted-foreground">Pilih tanggal dulu.</p>;
  if (state.status === "loading")
    return (
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-4" aria-busy="true" aria-label="Memuat slot">
        {Array.from({ length: 6 }, (_, i) => (
          <Skeleton key={i} className="h-12" />
        ))}
      </div>
    );
  if (state.status === "error")
    return (
      <p role="alert" className="text-sm text-destructive">
        {state.error}
      </p>
    );
  if (state.closed) return <p className="text-sm text-muted-foreground">Bengkel tutup{state.closedReason ? `: ${state.closedReason}` : ""}. Pilih tanggal lain.</p>;
  if (!state.slots.some((s) => s.state !== "past")) return <p className="text-sm text-muted-foreground">Semua jam di tanggal ini sudah lewat.</p>;
  return <SlotGrid slots={state.slots} value={value} onChange={onChange} name="jam-admin" showRemaining />;
}
