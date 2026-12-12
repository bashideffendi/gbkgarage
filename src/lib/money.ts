// Uang selalu Int rupiah (CLAUDE.md aturan 1). Semua tampilan rupiah lewat file ini.

const groupFormatter = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 0 });
const shortFormatter = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 1 });

function assertRupiah(value: number): void {
  if (!Number.isSafeInteger(value)) {
    throw new TypeError(`Nilai rupiah harus bilangan bulat, dapat: ${value}`);
  }
}

/** 1250000 → "Rp1.250.000"; -5000 → "-Rp5.000" */
export function formatRupiah(value: number): string {
  assertRupiah(value);
  const sign = value < 0 ? "-" : "";
  return `${sign}Rp${groupFormatter.format(Math.abs(value))}`;
}

/** Bentuk ringkas untuk kartu ringkasan: 12500000 → "Rp12,5 jt". Di bawah 1 juta tetap lengkap. */
export function formatRupiahShort(value: number): string {
  assertRupiah(value);
  const sign = value < 0 ? "-" : "";
  const abs = Math.abs(value);
  if (abs >= 1_000_000_000) return `${sign}Rp${shortFormatter.format(abs / 1_000_000_000)} M`;
  if (abs >= 1_000_000) return `${sign}Rp${shortFormatter.format(abs / 1_000_000)} jt`;
  return formatRupiah(value);
}

/** "Rp1.250.000", "1.250.000", "1250000", "1.250.000,00" → 1250000. Input tidak sah → null. */
export function parseRupiah(input: string): number | null {
  const cleaned = input.trim().replace(/^rp\.?/i, "").replace(/[\s.]/g, "").replace(/,0{1,2}$/, "");
  if (!/^\d+$/.test(cleaned)) return null;
  const value = Number(cleaned);
  return Number.isSafeInteger(value) ? value : null;
}
