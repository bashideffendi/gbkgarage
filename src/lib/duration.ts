// Tanpa date-fns supaya bisa dipakai komponen publik tanpa menambah JS (anggaran kinerja SPEC 14).

/** Durasi pekerjaan: 30 → "30 menit", 60 → "1 jam", 90 → "1,5 jam", 135 → "2 jam 15 menit". */
export function formatDuration(minutes: number): string {
  if (minutes < 60) return `${minutes} menit`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (rest === 0) return `${hours} jam`;
  if (rest === 30) return `${hours},5 jam`;
  return `${hours} jam ${rest} menit`;
}
