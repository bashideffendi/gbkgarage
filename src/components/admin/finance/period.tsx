import { ArrowDownIcon, ArrowUpIcon, MinusIcon } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { addDays, PERIOD_PRESETS, type Delta, type Period } from "@/modules/finance/service";

// Pemilih periode berbasis query string (tanpa JS): preset + rentang tanggal sendiri.

export function PeriodPicker({ base, period, extra = {} }: { base: string; period: Period; extra?: Record<string, string | undefined> }) {
  const keep = Object.entries(extra).filter((e): e is [string, string] => !!e[1]);
  const href = (p: string) => {
    const q = new URLSearchParams([...keep, ["p", p]]);
    return `${base}?${q.toString()}`;
  };
  return (
    <div className="flex flex-wrap items-center gap-2">
      <nav aria-label="Periode" className="flex flex-wrap gap-1">
        {PERIOD_PRESETS.map((p) => (
          <Link
            key={p.key}
            href={href(p.key)}
            aria-current={period.key === p.key ? "page" : undefined}
            className={cn(
              "rounded-md border px-2.5 py-1 text-[13px]",
              period.key === p.key ? "border-primary bg-primary text-primary-foreground" : "bg-card text-muted-foreground hover:text-foreground",
            )}
          >
            {p.label}
          </Link>
        ))}
      </nav>
      <details className="group relative" open={period.key === "custom"}>
        <summary className={cn("cursor-pointer list-none rounded-md border px-2.5 py-1 text-[13px]", period.key === "custom" ? "border-primary bg-primary text-primary-foreground" : "bg-card text-muted-foreground hover:text-foreground")}>
          {period.key === "custom" ? period.label : "Pilih tanggal"}
        </summary>
        <form method="get" action={base} className="mt-2 flex flex-wrap items-end gap-2 rounded-md border bg-card p-2 sm:absolute sm:right-0 sm:z-10 sm:shadow-md">
          {keep.map(([k, v]) => (
            <input key={k} type="hidden" name={k} value={v} />
          ))}
          <label className="text-[12px] text-muted-foreground">
            Dari
            <Input type="date" name="dari" defaultValue={period.from} className="mt-0.5 h-8 w-36" required />
          </label>
          <label className="text-[12px] text-muted-foreground">
            Sampai
            <Input type="date" name="sampai" defaultValue={addDays(period.to, -1)} className="mt-0.5 h-8 w-36" required />
          </label>
          <Button type="submit" size="sm">
            Terapkan
          </Button>
        </form>
      </details>
    </div>
  );
}

/** Kartu KPI dengan pembanding periode sebelumnya (▲/▼ + nilai). `invert` = turun itu bagus (mis. beban). */
export function Kpi({
  label,
  value,
  delta,
  deltaText,
  hint,
  invert,
}: {
  label: string;
  value: string;
  delta?: Delta;
  deltaText?: string;
  hint?: string;
  invert?: boolean;
}) {
  const good = delta ? (invert ? delta.dir === "down" : delta.dir === "up") : false;
  const bad = delta ? (invert ? delta.dir === "up" : delta.dir === "down") : false;
  const Icon = delta?.dir === "up" ? ArrowUpIcon : delta?.dir === "down" ? ArrowDownIcon : MinusIcon;
  return (
    <div className="min-w-0 px-4 py-3.5">
      <dt className="truncate text-[13px] text-muted-foreground">{label}</dt>
      <dd className="mt-1.5 truncate text-xl font-semibold tracking-tight tabular sm:text-[22px]">{value}</dd>
      {delta || hint ? (
        <dd className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] text-muted-foreground">
          {delta ? (
            <span
              className={cn(
                "inline-flex items-center gap-0.5 rounded-sm px-1 py-px font-medium tabular",
                good && "bg-ok-subtle text-ok",
                bad && "bg-urgent-subtle text-urgent",
                !good && !bad && "bg-muted text-muted-foreground",
              )}
            >
              <Icon className="size-3" aria-hidden />
              <span className="sr-only">{delta.dir === "up" ? "naik" : delta.dir === "down" ? "turun" : "sama"}</span>
              {delta.pct !== null ? `${Math.abs(delta.pct).toLocaleString("id-ID")}%` : deltaText}
            </span>
          ) : null}
          {delta && delta.pct !== null && deltaText ? <span className="tabular">{deltaText}</span> : null}
          {hint ? <span className="truncate">{hint}</span> : null}
        </dd>
      ) : null}
    </div>
  );
}
