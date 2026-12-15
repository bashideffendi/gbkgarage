"use client";

import { DndContext, KeyboardSensor, PointerSensor, TouchSensor, useDraggable, useDroppable, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { ArrowRightIcon, ClockIcon } from "lucide-react";
import Link from "next/link";
import { useOptimistic, useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { PlateChip } from "@/components/ui/plate-chip";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { StatusChip } from "@/components/ui/status-chip";
import { usePollRefresh } from "@/hooks/use-poll-refresh";
import { formatDateTime } from "@/lib/date";
import type { Role } from "@/lib/rbac";
import { cn } from "@/lib/utils";
import { changeWoStatus } from "@/modules/workorder/actions";
import { KANBAN_COLUMNS, WO_ACTION_LABEL, WO_STATUS_LABEL, WO_STATUS_TONE, checkWoTransition, nextStatuses, sinceLabel, type WoStatus } from "@/modules/workorder/service";

export type KanbanCard = {
  id: string;
  code: string;
  status: WoStatus;
  statusAt: string;
  plate: string;
  generationLabel: string;
  customerName: string;
  mechanics: Array<{ id: string; name: string }>;
  estimate: "NONE" | "DRAFT" | "WAITING" | "APPROVED" | "PARTIAL" | "DECLINED";
  promisedAt: string | null;
};

const ESTIMATE_CHIP: Partial<Record<KanbanCard["estimate"], { tone: "attention" | "ok" | "info" | "neutral"; label: string }>> = {
  DRAFT: { tone: "neutral", label: "Estimasi draf" },
  WAITING: { tone: "attention", label: "Menunggu jawaban" },
  APPROVED: { tone: "ok", label: "Disetujui" },
  PARTIAL: { tone: "info", label: "Disetujui sebagian" },
  DECLINED: { tone: "neutral", label: "Ditolak" },
};

function columnOf(status: WoStatus): WoStatus {
  return KANBAN_COLUMNS.find((c) => c.includes.includes(status))?.status ?? status;
}

export function KanbanBoard({ cards, role, userId, now }: { cards: KanbanCard[]; role: Role; userId: string; now: string }) {
  usePollRefresh("/api/poll/board", 15_000);
  const [optimistic, move] = useOptimistic(cards, (state, action: { id: string; to: WoStatus }) =>
    state.map((c) => (c.id === action.id ? { ...c, status: action.to, statusAt: new Date().toISOString() } : c)),
  );
  const [, startTransition] = useTransition();
  const [openId, setOpenId] = useState<string | null>(null);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 6 } }),
    useSensor(KeyboardSensor),
  );
  const nowDate = new Date(now);

  function requestMove(card: KanbanCard, to: WoStatus) {
    const assigned = card.mechanics.some((m) => m.id === userId);
    const check = checkWoTransition(card.status, to, role, { assigned });
    if (!check.ok) {
      toast.error(check.reason);
      return;
    }
    startTransition(async () => {
      move({ id: card.id, to });
      const res = await changeWoStatus({ workOrderId: card.id, to });
      if (!res.ok) toast.error(res.error);
      else toast.success(`${card.code}: ${WO_STATUS_LABEL[to]}`);
    });
  }

  function onDragEnd(event: DragEndEvent) {
    const card = optimistic.find((c) => c.id === event.active.id);
    const target = event.over?.id as WoStatus | undefined;
    if (!card || !target || columnOf(card.status) === target) return;
    // Kolom Dikerjakan menampung status turunannya; drop ke kolom berarti status kolom itu.
    requestMove(card, target);
  }

  const open = optimistic.find((c) => c.id === openId) ?? null;

  return (
    <>
      <DndContext sensors={sensors} onDragEnd={onDragEnd} accessibility={{ screenReaderInstructions: { draggable: "Tekan spasi untuk mengangkat kartu, panah untuk memindah kolom, spasi lagi untuk meletakkan." } }}>
        <div className="-mx-4 overflow-x-auto px-4 pb-4 sm:-mx-6 sm:px-6">
          <div className="grid auto-cols-[minmax(240px,1fr)] grid-flow-col gap-3 xl:auto-cols-[minmax(160px,1fr)] xl:gap-2">
            {KANBAN_COLUMNS.map((col) => {
              const list = optimistic.filter((c) => col.includes.includes(c.status));
              return (
                <Column key={col.status} id={col.status} label={col.label} count={list.length}>
                  {list.map((card) => (
                    <Card key={card.id} card={card} now={nowDate} onOpen={() => setOpenId(card.id)} />
                  ))}
                </Column>
              );
            })}
          </div>
        </div>
      </DndContext>

      <Sheet open={!!open} onOpenChange={(o) => !o && setOpenId(null)}>
        <SheetContent className="w-full gap-0 sm:max-w-md">
          {open ? (
            <>
              <SheetHeader className="border-b">
                <SheetTitle className="flex items-center gap-2">
                  <PlateChip plate={open.plate} /> <span className="font-mono text-sm">{open.code}</span>
                </SheetTitle>
                <SheetDescription>
                  {open.customerName} · {open.generationLabel}
                </SheetDescription>
              </SheetHeader>
              <div className="space-y-5 p-4">
                <dl className="grid grid-cols-2 gap-3 text-sm">
                  <div>
                    <dt className="text-[13px] text-muted-foreground">Status</dt>
                    <dd className="mt-1">
                      <StatusChip tone={WO_STATUS_TONE[open.status]}>{WO_STATUS_LABEL[open.status]}</StatusChip>
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[13px] text-muted-foreground">Sejak</dt>
                    <dd className="mt-1 tabular">{sinceLabel(new Date(open.statusAt), nowDate)}</dd>
                  </div>
                  <div>
                    <dt className="text-[13px] text-muted-foreground">Mekanik</dt>
                    <dd className="mt-1">{open.mechanics.map((m) => m.name).join(", ") || "Belum ditugaskan"}</dd>
                  </div>
                  <div>
                    <dt className="text-[13px] text-muted-foreground">Janji selesai</dt>
                    <dd className="mt-1">{open.promisedAt ? formatDateTime(new Date(open.promisedAt)) : "–"}</dd>
                  </div>
                </dl>
                <div className="space-y-2">
                  <p className="text-sm font-medium">Pindahkan ke</p>
                  <div className="flex flex-wrap gap-2">
                    {nextStatuses(open.status, role, open.mechanics.some((m) => m.id === userId))
                      .filter((s) => s !== "DONE")
                      .map((s) => (
                        <Button key={s} size="sm" variant={s === "CANCELLED" ? "ghost" : "outline"} onClick={() => requestMove(open, s)}>
                          {WO_ACTION_LABEL[s] ?? WO_STATUS_LABEL[s]}
                        </Button>
                      ))}
                  </div>
                </div>
                <Button asChild className="w-full">
                  <Link href={`/admin/wo/${open.id}`}>
                    Buka Detail WO <ArrowRightIcon aria-hidden />
                  </Link>
                </Button>
              </div>
            </>
          ) : null}
        </SheetContent>
      </Sheet>
    </>
  );
}

function Column({ id, label, count, children }: { id: WoStatus; label: string; count: number; children: React.ReactNode }) {
  const { isOver, setNodeRef } = useDroppable({ id });
  return (
    <section
      ref={setNodeRef}
      aria-label={`${label}, ${count} WO`}
      className={cn("flex min-h-[60svh] flex-col rounded-md border bg-muted/40 transition-colors", isOver && "border-primary bg-primary/5")}
    >
      <h2 className="flex items-center justify-between border-b px-3 py-2 text-sm font-semibold">
        {label}
        <span className="tabular rounded-full bg-background px-2 text-xs font-medium text-muted-foreground">{count}</span>
      </h2>
      <div className="flex flex-1 flex-col gap-2 p-2">
        {children}
        {count === 0 ? <p className="px-1 py-6 text-center text-[13px] text-muted-foreground">Kosong</p> : null}
      </div>
    </section>
  );
}

function Card({ card, now, onOpen }: { card: KanbanCard; now: Date; onOpen: () => void }) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({ id: card.id });
  const style = transform ? { transform: `translate3d(${transform.x}px, ${transform.y}px, 0)` } : undefined;
  const est = ESTIMATE_CHIP[card.estimate];
  // Status turunan di kolom Dikerjakan (Diperiksa, Menunggu persetujuan, Menunggu part) tampil sebagai label.
  const sub = columnOf(card.status) !== card.status ? card.status : null;
  const showEst = est && !(sub === "AWAITING_APPROVAL" && card.estimate === "WAITING");
  return (
    <article
      ref={setNodeRef}
      style={style}
      {...listeners}
      {...attributes}
      aria-label={`${card.code}, ${card.plate}`}
      onClick={onOpen}
      onKeyDown={(e) => {
        if (e.key === "Enter") onOpen();
        listeners?.onKeyDown?.(e);
      }}
      className={cn(
        "cursor-grab touch-manipulation rounded-md border bg-card p-3 text-left shadow-xs outline-none transition-shadow focus-visible:ring-3 focus-visible:ring-ring/50 active:cursor-grabbing",
        isDragging && "z-10 shadow-lg",
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <PlateChip plate={card.plate} />
        <span className="flex items-center gap-1 text-[12px] text-muted-foreground tabular">
          <ClockIcon className="size-3" aria-hidden />
          {sinceLabel(new Date(card.statusAt), now)}
        </span>
      </div>
      <p className="mt-2 truncate text-sm font-medium">{card.customerName}</p>
      <p className="truncate text-[12px] text-muted-foreground">
        {card.generationLabel} · <span className="font-mono">{card.code}</span>
      </p>
      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        {sub ? <StatusChip tone={WO_STATUS_TONE[sub]}>{WO_STATUS_LABEL[sub]}</StatusChip> : null}
        {showEst ? <StatusChip tone={est.tone}>{est.label}</StatusChip> : null}
      </div>
      <p className="mt-2 truncate text-[12px] text-muted-foreground">{card.mechanics.length > 0 ? card.mechanics.map((m) => m.name).join(", ") : "Belum ada mekanik"}</p>
    </article>
  );
}
