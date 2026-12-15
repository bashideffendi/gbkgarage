import { CameraIcon } from "lucide-react";
import { PlateChip } from "@/components/ui/plate-chip";
import { StatusChip, type StatusTone } from "@/components/ui/status-chip";
import { cn } from "@/lib/utils";

// Ilustrasi halaman lacak servis (/s/[token]) untuk beranda. Isinya statis dan diberi keterangan "contoh".

const STAGES = ["Diterima", "Inspeksi", "Dikerjakan", "Siap Diambil"];
const DONE_UNTIL = 1;

const FINDINGS: Array<{ item: string; note: string; tone: StatusTone; label: string }> = [
  { item: "Oli Mesin", note: "Level dan warna normal", tone: "ok", label: "Baik" },
  { item: "Kampas Rem Depan", note: "Mulai tipis", tone: "attention", label: "Perlu perhatian" },
  { item: "Karet Support Shock Depan", note: "Aus, berbunyi saat melewati jalan rusak", tone: "urgent", label: "Segera ditangani" },
  { item: "Aki", note: "Tegangan normal", tone: "ok", label: "Baik" },
];

const ESTIMATE = [
  { job: "Ganti Karet Support Shock Depan", advice: "Disarankan sekarang" },
  { job: "Ganti Kampas Rem Depan", advice: "Bisa ditunda" },
];

export function ServicePreview() {
  return (
    <figure className="min-w-0 rounded-md border bg-background p-2.5 sm:p-4">
      <div className="overflow-hidden rounded-md border bg-card text-foreground">
        <div className="flex items-center justify-between gap-3 border-b bg-muted/65 px-3 py-3 sm:px-4">
          <div className="flex min-w-0 items-center gap-2.5">
            <PlateChip plate="AD1234GB" />
            <span className="truncate text-[13px] text-muted-foreground">Sirion 2011–2017 · AT</span>
          </div>
          <span className="shrink-0 font-mono text-xs text-muted-foreground">W2612-0041</span>
        </div>

        <div className="px-3 pt-4 sm:px-4">
          <ol className="grid grid-cols-4 gap-1.5" aria-label="Tahap servis">
            {STAGES.map((stage, index) => (
              <li key={stage}>
                <span aria-hidden className={cn("block h-1 rounded-full", index <= DONE_UNTIL ? "bg-foreground" : "bg-muted")} />
                <span
                  className={cn(
                    "mt-1.5 block text-[11px] leading-snug sm:text-xs",
                    index <= DONE_UNTIL ? "font-medium text-foreground" : "text-muted-foreground",
                  )}
                >
                  {stage}
                </span>
              </li>
            ))}
          </ol>
          <div className="mt-5 flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
            <p className="text-sm font-semibold">Hasil inspeksi</p>
            <StatusChip tone="attention">Menunggu persetujuanmu</StatusChip>
          </div>
        </div>

        <ul className="mt-3 divide-y border-y">
          {FINDINGS.map((finding) => (
            <li key={finding.item} className="flex items-center gap-2 px-3 py-2.5 sm:gap-3 sm:px-4">
              <span className="hidden size-9 shrink-0 place-items-center rounded-sm bg-muted text-muted-foreground sm:grid">
                <CameraIcon className="size-4" aria-hidden />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium">{finding.item}</span>
                <span className="block text-xs text-muted-foreground">{finding.note}</span>
              </span>
              <StatusChip tone={finding.tone}>{finding.label}</StatusChip>
            </li>
          ))}
        </ul>

        <div className="px-3 py-3.5 sm:px-4">
          <p className="text-sm font-semibold">Estimasi tambahan</p>
          <ul className="mt-2 space-y-1.5">
            {ESTIMATE.map((row) => (
              <li key={row.job} className="flex items-baseline justify-between gap-3 text-[13px] sm:text-sm">
                <span className="min-w-0">{row.job}</span>
                <span className="shrink-0 text-xs text-muted-foreground">{row.advice}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
      <figcaption className="px-1 pt-3 text-xs text-muted-foreground">Contoh halaman lacak servis.</figcaption>
    </figure>
  );
}
