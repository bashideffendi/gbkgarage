import { CheckIcon, InfoIcon, MinusIcon, OctagonAlertIcon, TriangleAlertIcon } from "lucide-react";
import { cn } from "@/lib/utils";

// Warna semantik selalu bersama ikon + label, tidak pernah warna saja (SPEC 11.2).

export type StatusTone = "ok" | "attention" | "urgent" | "info" | "neutral";

const toneClass: Record<StatusTone, string> = {
  ok: "bg-ok-subtle text-ok",
  attention: "bg-attention-subtle text-attention",
  urgent: "bg-urgent-subtle text-urgent",
  info: "bg-info-subtle text-info",
  neutral: "bg-muted text-muted-foreground",
};

const toneIcon: Record<StatusTone, typeof CheckIcon> = {
  ok: CheckIcon,
  attention: TriangleAlertIcon,
  urgent: OctagonAlertIcon,
  info: InfoIcon,
  neutral: MinusIcon,
};

export function StatusChip({ tone, children, className }: { tone: StatusTone; children: React.ReactNode; className?: string }) {
  const Icon = toneIcon[tone];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap",
        toneClass[tone],
        className,
      )}
    >
      <Icon className="size-3" aria-hidden />
      {children}
    </span>
  );
}
