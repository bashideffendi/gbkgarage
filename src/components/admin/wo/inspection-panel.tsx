"use client";

import { ChevronDownIcon, LightbulbIcon, Trash2Icon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { StatusChip } from "@/components/ui/status-chip";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { attachInspectionPhoto, completeInspection, proposeEstimateItem, removeInspectionPhoto, updateInspectionItem } from "@/modules/inspection/actions";
import { INSPECTION_STATUS_LABEL, INSPECTION_STATUS_TONE, MAX_PHOTOS_PER_ITEM, type InspectionStatusKey } from "@/modules/inspection/service";
import { mediaUrl } from "@/modules/media/service";
import { PhotoUploader } from "./photo-uploader";

export type InspectionItemView = {
  id: string;
  group: string;
  label: string;
  status: InspectionStatusKey;
  note: string | null;
  measurement: string | null;
  photos: Array<{ id: string; full: string; thumb: string }>;
};

const STATUS_BUTTONS: Array<{ status: InspectionStatusKey; label: string; className: string }> = [
  { status: "OK", label: "Baik", className: "data-[active=true]:border-ok data-[active=true]:bg-ok-subtle data-[active=true]:text-ok" },
  { status: "ATTENTION", label: "Perlu perhatian", className: "data-[active=true]:border-attention data-[active=true]:bg-attention-subtle data-[active=true]:text-attention" },
  { status: "URGENT", label: "Segera ditangani", className: "data-[active=true]:border-urgent data-[active=true]:bg-urgent-subtle data-[active=true]:text-urgent" },
];

/** Tombol status besar (≥ 44 px, SPEC 7.4). */
export function StatusButtons({ value, onChange, disabled, size = "md" }: { value: InspectionStatusKey; onChange: (s: InspectionStatusKey) => void; disabled?: boolean; size?: "md" | "lg" }) {
  return (
    <div role="radiogroup" aria-label="Status" className="grid grid-cols-3 gap-2">
      {STATUS_BUTTONS.map((b) => (
        <button
          key={b.status}
          type="button"
          role="radio"
          aria-checked={value === b.status}
          data-active={value === b.status}
          disabled={disabled}
          onClick={() => onChange(value === b.status ? "NOT_CHECKED" : b.status)}
          className={cn(
            "rounded-md border bg-card px-2 text-sm font-medium transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50",
            size === "lg" ? "min-h-14" : "min-h-11",
            b.className,
          )}
        >
          {b.label}
        </button>
      ))}
    </div>
  );
}

/** Editor satu item inspeksi: status, ukuran, catatan, foto, dan usulkan pekerjaan. Dipakai di detail WO dan mode mekanik. */
export function InspectionItemEditor({ workOrderId, item, readOnly, size = "md" }: { workOrderId: string; item: InspectionItemView; readOnly?: boolean; size?: "md" | "lg" }) {
  const router = useRouter();
  const [status, setStatus] = useState(item.status);
  const [note, setNote] = useState(item.note ?? "");
  const [measurement, setMeasurement] = useState(item.measurement ?? "");
  const [pending, startTransition] = useTransition();
  const [proposed, setProposed] = useState(false);

  function save(patch: { status?: InspectionStatusKey; note?: string; measurement?: string }) {
    startTransition(async () => {
      const res = await updateInspectionItem({ itemId: item.id, ...patch });
      if (!res.ok) {
        toast.error(res.error);
        setStatus(item.status);
      } else if (patch.status) router.refresh();
    });
  }

  function propose() {
    startTransition(async () => {
      const res = await proposeEstimateItem({
        workOrderId,
        kind: "LABOR",
        description: `${item.label}${note ? `: ${note}` : ""}`.slice(0, 200),
        priority: status === "URGENT" ? "URGENT" : "RECOMMENDED",
        inspectionItemId: item.id,
      });
      if (!res.ok) toast.error(res.error);
      else {
        setProposed(true);
        toast.success("Diusulkan ke estimasi.");
        router.refresh();
      }
    });
  }

  return (
    <div className="space-y-3">
      <StatusButtons
        value={status}
        disabled={readOnly}
        size={size}
        onChange={(s) => {
          setStatus(s);
          save({ status: s });
        }}
      />
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-[120px_minmax(0,1fr)]">
        <Input
          aria-label={`Ukuran ${item.label}`}
          placeholder="Ukuran"
          value={measurement}
          disabled={readOnly}
          onChange={(e) => setMeasurement(e.target.value)}
          onBlur={() => measurement !== (item.measurement ?? "") && save({ measurement })}
        />
        <Textarea
          aria-label={`Catatan ${item.label}`}
          placeholder="Catatan (boleh pakai suara dari keyboard HP)"
          rows={1}
          value={note}
          disabled={readOnly}
          onChange={(e) => setNote(e.target.value)}
          onBlur={() => note !== (item.note ?? "") && save({ note })}
          className="min-h-9"
        />
      </div>
      <div className="flex flex-wrap items-start gap-2">
        {item.photos.map((p) => (
          <figure key={p.id} className="group relative size-16 overflow-hidden rounded-md border">
            <a href={mediaUrl(p.full)} target="_blank" rel="noopener noreferrer" aria-label={`Buka foto ${item.label}`}>
              {/* eslint-disable-next-line @next/next/no-img-element -- foto sudah dikompres di browser (SPEC 10.3) */}
              <img src={mediaUrl(p.thumb)} alt={`Foto ${item.label}`} loading="lazy" className="size-full object-cover" />
            </a>
            {!readOnly ? (
              <button
                type="button"
                aria-label="Hapus foto"
                className="absolute top-0.5 right-0.5 grid size-6 place-items-center rounded-full bg-card/90 opacity-0 shadow group-hover:opacity-100 focus-visible:opacity-100 max-sm:opacity-100"
                onClick={() =>
                  startTransition(async () => {
                    const res = await removeInspectionPhoto({ itemId: item.id, mediaId: p.id });
                    if (!res.ok) toast.error(res.error);
                    else router.refresh();
                  })
                }
              >
                <Trash2Icon className="size-3.5" />
              </button>
            ) : null}
          </figure>
        ))}
        {!readOnly ? (
          <PhotoUploader
            workOrderId={workOrderId}
            remaining={MAX_PHOTOS_PER_ITEM - item.photos.length}
            onUploaded={async (mediaId) => {
              const res = await attachInspectionPhoto({ itemId: item.id, mediaId });
              if (!res.ok) throw new Error(res.error);
              router.refresh();
            }}
          />
        ) : null}
      </div>
      {!readOnly && (status === "ATTENTION" || status === "URGENT") ? (
        <Button type="button" variant="outline" size="sm" disabled={pending || proposed} onClick={propose}>
          <LightbulbIcon aria-hidden /> {proposed ? "Sudah diusulkan" : "Usulkan pekerjaan"}
        </Button>
      ) : null}
    </div>
  );
}

/** Daftar inspeksi per kelompok (detail WO, desktop). */
export function InspectionPanel({
  workOrderId,
  items,
  completed,
  readOnly,
}: {
  workOrderId: string;
  items: InspectionItemView[];
  completed: boolean;
  readOnly: boolean;
}) {
  const router = useRouter();
  const [openId, setOpenId] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const groups = [...new Set(items.map((i) => i.group))];

  return (
    <div className="space-y-4">
      {groups.map((group) => (
        <section key={group} aria-label={group} className="overflow-hidden rounded-md border bg-card">
          <h3 className="border-b px-4 py-2 text-sm font-semibold">{group}</h3>
          <ul className="divide-y">
            {items
              .filter((i) => i.group === group)
              .map((item) => {
                const open = openId === item.id;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      aria-expanded={open}
                      onClick={() => setOpenId(open ? null : item.id)}
                      className="flex w-full items-center gap-3 px-4 py-2.5 text-left text-sm hover:bg-muted/60 focus-visible:bg-muted/60 focus-visible:outline-none"
                    >
                      <span className="min-w-0 flex-1 truncate">{item.label}</span>
                      {item.measurement ? <span className="text-[12px] text-muted-foreground tabular">{item.measurement}</span> : null}
                      {item.photos.length > 0 ? <span className="text-[12px] text-muted-foreground">{item.photos.length} foto</span> : null}
                      <StatusChip tone={INSPECTION_STATUS_TONE[item.status]}>{INSPECTION_STATUS_LABEL[item.status]}</StatusChip>
                      <ChevronDownIcon className={cn("size-4 shrink-0 text-muted-foreground transition-transform", open && "rotate-180")} aria-hidden />
                    </button>
                    {open ? (
                      <div className="border-t bg-muted/30 px-4 py-3">
                        <InspectionItemEditor key={`${item.id}:${item.photos.length}`} workOrderId={workOrderId} item={item} readOnly={readOnly} />
                      </div>
                    ) : null}
                  </li>
                );
              })}
          </ul>
        </section>
      ))}
      {!readOnly && !completed ? (
        <Button
          variant="outline"
          disabled={pending}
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
          Tandai pemeriksaan selesai
        </Button>
      ) : null}
    </div>
  );
}
