// Nomor HP disimpan "62xxxxxxxxxx" (CLAUDE.md aturan 2). Hanya nomor seluler (62 8xx), karena dipakai untuk WhatsApp.

const MOBILE_62 = /^628\d{7,11}$/;

/** "0812-3456-7890", "+62 812 3456 7890", "812..." → "6281234567890". Tidak sah → null. */
export function normalizePhone(input: string): string | null {
  const digits = input.replace(/[^\d+]/g, "").replace(/(?!^)\+/g, "");
  let n = digits.startsWith("+") ? digits.slice(1) : digits;
  if (n.startsWith("0")) n = `62${n.slice(1)}`;
  else if (n.startsWith("8")) n = `62${n}`;
  return MOBILE_62.test(n) ? n : null;
}

export function isValidPhone(input: string): boolean {
  return normalizePhone(input) !== null;
}

/** "6281234567890" → "0812-3456-7890" */
export function formatPhone(normalized: string): string {
  const local = normalized.startsWith("62") ? `0${normalized.slice(2)}` : normalized;
  return [local.slice(0, 4), local.slice(4, 8), local.slice(8)].filter(Boolean).join("-");
}
