import type { Tx } from "./db";
import { TIME_ZONE } from "./date";

// Nomor dokumen: prefiks + YYMM (WIB) + urutan 4 digit, mis. T2612-0012 (SPEC 5).

export function docPeriod(date: Date): string {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: TIME_ZONE, year: "2-digit", month: "2-digit" }).formatToParts(date);
  const yy = parts.find((p) => p.type === "year")?.value ?? "00";
  const mm = parts.find((p) => p.type === "month")?.value ?? "00";
  return `${yy}${mm}`;
}

export function formatDocNumber(prefix: string, date: Date, seq: number): string {
  return `${prefix}${docPeriod(date)}-${String(seq).padStart(4, "0")}`;
}

/** Ambil nomor berikutnya dari Counter di dalam transaksi yang sama (aman untuk permintaan bersamaan). */
export async function nextDocNumber(tx: Tx, prefix: string, date = new Date()): Promise<string> {
  const key = `${prefix}${docPeriod(date)}`;
  const rows = await tx.$queryRaw<Array<{ value: number }>>`
    INSERT INTO counter (key, value) VALUES (${key}, 1)
    ON CONFLICT (key) DO UPDATE SET value = counter.value + 1
    RETURNING value`;
  return formatDocNumber(prefix, date, rows[0]?.value ?? 1);
}
