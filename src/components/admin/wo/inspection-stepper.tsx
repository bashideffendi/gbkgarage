"use client";

import { CheckCheckIcon, ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { StatusChip } from "@/components/ui/status-chip";
import { completeInspection } from "@/modules/inspection/actions";
import { INSPECTION_STATUS_LABEL, INSPECTION_STATUS_TONE } from "@/modules/inspection/service";
import { InspectionItemEditor, type InspectionItemView } from "./inspection-panel";

/** Inspeksi di HP: satu item per layar, geser atau tombol untuk pindah (SPEC 7.4). */
export function InspectionStepper({ workOrderId, items, completed, readOnly }: { workOrderId: string; items: InspectionItemView[]; completed: boolean; readOnly: boolean }) {
  const router = useRouter();
  const firstUnchecked = items.findIndex((i) => i.status === "NOT_CHECKED");
  const [index, setIndex] = useState(firstUnchecked >= 0 ? firstUnchecked : 0);
  const [pending, startTransition] = useTransition();
  const touchX = useRef<number | null>(null);
  const item = items[index];
  if (!item) return null;
  const checked = items.filter((i) => i.status !== "NOT_CHECKED").length;
  const go = (d: number) => setIndex((i) => Math.min(items.length - 1, Math.max(0, i + d)));

  return (
    <div
      className="space-y-4"
      onTouchStart={(e) => {
        const t = e.target as HTMLElement;
        // Jangan bentrok dengan input teks.
        touchX.current = t.closest("input,textarea,button") ? null : (e.touches[0]?.clientX ?? null);
      }}
      onTouchEnd={(e) => {
        if (touchX.current === null) return;
        const dx = (e.changedTouches[0]?.clientX ?? 0) - touchX.current;
        if (Math.abs(dx) > 60) go(dx < 0 ? 1 : -1);
        touchX.current = null;
      }}
    >
      <div className="flex items-center justify-between text-sm">
        <span className="text-muted-foreground">
          Item <strong className="text-foreground tabular">{index + 1}</strong> dari {items.length}
        </span>
        <span className="text-muted-foreground tabular">{checked} sudah dicek</span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden>
        <div className="h-full bg-primary transition-[width]" style={{ width: `${(checked / items.length) * 100}%` }} />
      </div>

      <section aria-label={item.label} className="space-y-3 rounded-md border bg-card p-4">
        <div>
          <p className="text-[12px] font-medium tracking-wide text-muted-foreground uppercase">{item.group}</p>
          <div className="flex items-start justify-between gap-2">
            <h2 className="text-lg font-semibold">{item.label}</h2>
            <StatusChip tone={INSPECTION_STATUS_TONE[item.status]}>{INSPECTION_STATUS_LABEL[item.status]}</StatusChip>
          </div>
        </div>
        <InspectionItemEditor key={item.id} workOrderId={workOrderId} item={item} readOnly={readOnly} size="lg" />
      </section>

      <div className="grid grid-cols-2 gap-3">
        <Button variant="outline" className="h-12" disabled={index === 0} onClick={() => go(-1)}>
          <ChevronLeftIcon aria-hidden /> Sebelumnya
        </Button>
        {index < items.length - 1 ? (
          <Button className="h-12" onClick={() => go(1)}>
            Berikutnya <ChevronRightIcon aria-hidden />
          </Button>
        ) : (
          <Button
            className="h-12"
            disabled={readOnly || completed || pending}
            onClick={() =>
              startTransition(async () => {
                const res = await completeInspection({ workOrderId });
                if (!res.ok) toast.error(res.error);
                else {
                  toast.success("Pemeriksaan ditandai selesai.");
                  router.refresh();
                }
              })
            }
          >
            <CheckCheckIcon aria-hidden /> {completed ? "Sudah selesai" : "Selesai periksa"}
          </Button>
        )}
      </div>

      <nav aria-label="Lompat ke item" className="flex flex-wrap gap-1.5">
        {items.map((it, i) => (
          <button
            key={it.id}
            type="button"
            onClick={() => setIndex(i)}
            aria-label={`${it.label}: ${INSPECTION_STATUS_LABEL[it.status]}`}
            aria-current={i === index ? "step" : undefined}
            className={
              "size-11 rounded-sm border text-[13px] tabular " +
              (i === index ? "ring-2 ring-primary " : "") +
              (it.status === "OK" ? "border-ok bg-ok-subtle text-ok" : it.status === "ATTENTION" ? "border-attention bg-attention-subtle text-attention" : it.status === "URGENT" ? "border-urgent bg-urgent-subtle text-urgent" : "bg-card text-muted-foreground")
            }
          >
            {i + 1}
          </button>
        ))}
      </nav>
    </div>
  );
}
