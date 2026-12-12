import { normalizePhone } from "./phone";

// Semua link WhatsApp dibuat di sini (CLAUDE.md aturan 3). Teks template datang dari Setting.

const VARIABLE = /\{([a-z_]+)\}/g;

export type TemplateVars = Record<string, string | number>;

/** Nama variabel yang dipakai template, tanpa duplikat, sesuai urutan muncul. */
export function extractVariables(template: string): string[] {
  return [...new Set([...template.matchAll(VARIABLE)].map((m) => m[1] as string))];
}

/** Validasi saat owner menyimpan template: variabel yang tidak dikenal ditolak. */
export function validateTemplate(template: string, allowed: readonly string[]) {
  const unknown = extractVariables(template).filter((v) => !allowed.includes(v));
  return { ok: unknown.length === 0, unknown };
}

/** Isi template. Variabel yang tidak punya nilai dibiarkan apa adanya dan dilaporkan di `missing`. */
export function renderTemplate(template: string, vars: TemplateVars) {
  const missing: string[] = [];
  const text = template.replace(VARIABLE, (whole, name: string) => {
    const value = vars[name];
    if (value === undefined || value === "") {
      missing.push(name);
      return whole;
    }
    return String(value);
  });
  return { text, missing: [...new Set(missing)] };
}

/** Link wa.me. Nomor harus bisa dinormalisasi ke 62…, kalau tidak → null. */
export function buildWaLink(phone: string, text: string): string | null {
  const normalized = normalizePhone(phone);
  if (!normalized) return null;
  return `https://wa.me/${normalized}?text=${encodeURIComponent(text)}`;
}

/** Mode prototipe (SPEC 12.1): tombol Kirim WA hanya menampilkan pratinjau, tidak membuka wa.me. */
export function isWaDryRun(env: Record<string, string | undefined> = process.env): boolean {
  return env.WA_DRY_RUN !== "false";
}
