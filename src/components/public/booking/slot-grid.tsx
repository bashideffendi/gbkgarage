"use client";

import { cn } from "@/lib/utils";

export type ClientSlot = { time: string; state: "available" | "full" | "past"; remaining: number };

/** Pilihan jam satu tanggal. Slot penuh terlihat tetapi tidak bisa dipilih (SPEC 7.2). Slot yang sudah lewat disembunyikan. */
export function SlotGrid({
  slots,
  value,
  onChange,
  name = "jam",
  invalid,
  showRemaining = true,
}: {
  slots: ClientSlot[];
  value: string;
  onChange: (time: string) => void;
  name?: string;
  invalid?: boolean;
  showRemaining?: boolean;
}) {
  const visible = slots.filter((s) => s.state !== "past");
  return (
    <div role="radiogroup" aria-label="Pilih jam" aria-invalid={invalid || undefined} className="grid grid-cols-3 gap-2 sm:grid-cols-4">
      {visible.map((slot) => {
        const disabled = slot.state !== "available";
        const checked = value === slot.time;
        return (
          <label
            key={slot.time}
            className={cn(
              "relative flex min-h-12 flex-col items-center justify-center rounded-sm border px-2 py-1.5 text-center transition-colors",
              "has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/50",
              disabled
                ? "cursor-not-allowed bg-muted/50 text-muted-foreground"
                : checked
                  ? "cursor-pointer border-primary bg-primary text-primary-foreground"
                  : "cursor-pointer hover:border-foreground/30 hover:bg-muted/60",
            )}
          >
            <input
              type="radio"
              name={name}
              value={slot.time}
              checked={checked}
              disabled={disabled}
              onChange={() => onChange(slot.time)}
              className="sr-only"
            />
            <span className={cn("text-[15px] font-semibold tabular", disabled && "line-through decoration-1")}>{slot.time.replace(":", ".")}</span>
            <span className={cn("text-[11px] leading-tight", checked ? "text-primary-foreground/85" : "text-muted-foreground")}>
              {disabled ? "Penuh" : showRemaining && slot.remaining === 1 ? "Sisa 1" : "Tersedia"}
            </span>
          </label>
        );
      })}
    </div>
  );
}
