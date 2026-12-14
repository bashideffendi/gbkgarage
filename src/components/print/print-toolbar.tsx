import Link from "next/link";
import { PrintButton } from "@/components/admin/wo/print-button";
import { cn } from "@/lib/utils";
import type { PrintFormat } from "./invoice-print";

/** Pilihan format + tombol cetak. Tidak ikut tercetak. */
export function PrintToolbar({ basePath, format, back }: { basePath: string; format: PrintFormat; back?: { href: string; label: string } }) {
  return (
    <div className="mx-auto mb-4 flex max-w-[148mm] flex-wrap items-center justify-between gap-2 print:hidden">
      {back ? (
        <Link href={back.href} className="text-sm text-muted-foreground hover:text-foreground">
          ← {back.label}
        </Link>
      ) : (
        <span />
      )}
      <div className="flex items-center gap-2">
        <div role="group" aria-label="Ukuran kertas" className="inline-flex rounded-md border p-0.5 text-sm">
          {(
            [
              ["a5", "A5"],
              ["80", "Struk 80 mm"],
            ] as const
          ).map(([f, label]) => (
            <Link
              key={f}
              href={`${basePath}?format=${f}`}
              aria-current={format === f ? "page" : undefined}
              className={cn("rounded-sm px-3 py-1.5", format === f ? "bg-primary text-primary-foreground" : "hover:bg-muted")}
            >
              {label}
            </Link>
          ))}
        </div>
        <PrintButton label="Cetak / PDF" />
      </div>
    </div>
  );
}
