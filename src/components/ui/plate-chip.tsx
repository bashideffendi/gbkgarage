import { formatPlate } from "@/lib/plate";
import { cn } from "@/lib/utils";

/** Chip plat bergaya plat nomor Indonesia: putih, teks hitam mono, border hitam (SPEC 11.5). */
export function PlateChip({ plate, className }: { plate: string; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center rounded-[3px] border-[1.5px] border-black bg-white px-1.5 py-px font-mono text-xs font-semibold tracking-wide whitespace-nowrap text-black",
        className,
      )}
    >
      {formatPlate(plate)}
    </span>
  );
}
