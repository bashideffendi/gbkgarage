// Plat disimpan huruf besar tanpa spasi (CLAUDE.md aturan 2), ditampilkan dengan spasi.

const PLATE = /^[A-Z]{1,2}\d{1,4}[A-Z]{0,3}$/;

/** "ad 1234 xy", "AD-1234-XY" → "AD1234XY". Tidak sah → null. */
export function normalizePlate(input: string): string | null {
  const compact = input.toUpperCase().replace(/[^A-Z0-9]/g, "");
  return PLATE.test(compact) ? compact : null;
}

/** "AD1234XY" → "AD 1234 XY" */
export function formatPlate(normalized: string): string {
  return normalized.replace(/([A-Z])(?=\d)|(\d)(?=[A-Z])/g, "$1$2 ");
}
