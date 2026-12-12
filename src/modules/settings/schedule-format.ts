import type { Schedule } from "./schema";

// Format jam buka untuk halaman publik. Murni, tanpa akses DB.

const DAY_NAMES = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
/** Urutan tampil: Senin dulu, Minggu terakhir. */
const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0];

/** "08:00" → "08.00" */
export function formatHhmm(value: string): string {
  return value.replace(":", ".");
}

/** Nama hari untuk sekumpulan hari: tiga hari berurutan atau lebih jadi rentang. [1,2,3,4,6] → "Senin - Kamis, Sabtu". */
export function dayListLabel(days: number[]): string {
  const positions = days.map((d) => WEEK_ORDER.indexOf(d)).sort((a, b) => a - b);
  const runs: number[][] = [];
  for (const pos of positions) {
    const run = runs.at(-1);
    if (run && run.at(-1) === pos - 1) run.push(pos);
    else runs.push([pos]);
  }
  const name = (pos: number) => DAY_NAMES[WEEK_ORDER[pos] ?? 0] ?? "";
  return runs
    .map((run) => {
      const first = run[0] ?? 0;
      const last = run.at(-1) ?? first;
      if (run.length >= 3) return `${name(first)} - ${name(last)}`;
      return run.map(name).join(", ");
    })
    .join(", ");
}

/** Kelompokkan hari dengan nilai yang sama, urut mulai Senin. Hari dengan nilai null dilewati. */
function groupDays(values: Array<string | null>): Array<{ label: string; value: string }> {
  const groups = new Map<string, number[]>();
  for (const day of WEEK_ORDER) {
    const value = values[day];
    if (value == null) continue;
    const list = groups.get(value);
    if (list) list.push(day);
    else groups.set(value, [day]);
  }
  return [...groups].map(([value, days]) => ({ label: dayListLabel(days), value }));
}

/** Baris jam buka: [{ label: "Senin - Sabtu", value: "08.00 - 16.00" }, { label: "Minggu", value: "Tutup" }]. */
export function openingHoursRows(schedule: Schedule) {
  return groupDays(
    schedule.days.map((d) => (d.open && d.close ? `${formatHhmm(d.open)} - ${formatHhmm(d.close)}` : "Tutup")),
  );
}

/** Baris jam istirahat untuk hari yang buka: [{ label: "Senin - Kamis, Sabtu", value: "12.00 - 13.00" }, …]. */
export function breakRows(schedule: Schedule) {
  return groupDays(
    schedule.days.map((d) =>
      d.open && d.close && d.breaks.length > 0
        ? d.breaks.map((b) => `${formatHhmm(b.start)} - ${formatHhmm(b.end)}`).join(", ")
        : null,
    ),
  );
}
