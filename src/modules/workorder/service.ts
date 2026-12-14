import type { Role } from "@/lib/rbac";

// Aturan status work order (SPEC 6.3). Murni, diuji di tests/unit/workorder-service.test.ts.

export const WO_STATUSES = [
  "QUEUED",
  "INSPECTING",
  "AWAITING_APPROVAL",
  "IN_PROGRESS",
  "WAITING_PARTS",
  "QC",
  "READY",
  "DONE",
  "CANCELLED",
] as const;
export type WoStatus = (typeof WO_STATUSES)[number];

export const ACTIVE_WO_STATUSES: WoStatus[] = ["QUEUED", "INSPECTING", "AWAITING_APPROVAL", "IN_PROGRESS", "WAITING_PARTS", "QC", "READY"];

/** Kolom papan Kanban. WAITING_PARTS tampil di kolom Dikerjakan dengan badge. */
export const KANBAN_COLUMNS: Array<{ status: WoStatus; label: string; includes: WoStatus[] }> = [
  { status: "QUEUED", label: "Antre", includes: ["QUEUED"] },
  { status: "INSPECTING", label: "Diperiksa", includes: ["INSPECTING"] },
  { status: "AWAITING_APPROVAL", label: "Menunggu persetujuan", includes: ["AWAITING_APPROVAL"] },
  { status: "IN_PROGRESS", label: "Dikerjakan", includes: ["IN_PROGRESS", "WAITING_PARTS"] },
  { status: "QC", label: "Cek akhir", includes: ["QC"] },
  { status: "READY", label: "Siap diambil", includes: ["READY"] },
];

type Rule = { to: WoStatus; roles: "ALL" | "STAFF" };

const RULES: Record<WoStatus, Rule[]> = {
  QUEUED: [{ to: "INSPECTING", roles: "ALL" }],
  INSPECTING: [
    { to: "AWAITING_APPROVAL", roles: "ALL" },
    { to: "IN_PROGRESS", roles: "ALL" },
  ],
  AWAITING_APPROVAL: [{ to: "IN_PROGRESS", roles: "STAFF" }],
  IN_PROGRESS: [
    { to: "WAITING_PARTS", roles: "ALL" },
    { to: "QC", roles: "ALL" },
  ],
  WAITING_PARTS: [{ to: "IN_PROGRESS", roles: "ALL" }],
  QC: [
    { to: "IN_PROGRESS", roles: "STAFF" },
    { to: "READY", roles: "STAFF" },
  ],
  READY: [{ to: "DONE", roles: "STAFF" }],
  DONE: [],
  CANCELLED: [],
};

const CANCELLABLE: WoStatus[] = ["QUEUED", "INSPECTING", "AWAITING_APPROVAL", "IN_PROGRESS", "WAITING_PARTS", "QC"];

export type TransitionCheck = { ok: true } | { ok: false; reason: string };

/** Apakah peran ini boleh memindahkan WO dari → ke. MEKANIK hanya untuk WO yang ditugaskan kepadanya. */
export function checkWoTransition(from: WoStatus, to: WoStatus, role: Role, opts: { assigned: boolean }): TransitionCheck {
  if (from === to) return { ok: false, reason: "Status tidak berubah." };
  if (role === "MEKANIK" && !opts.assigned) return { ok: false, reason: "WO ini tidak ditugaskan ke kamu." };
  if (to === "CANCELLED") {
    if (role === "MEKANIK") return { ok: false, reason: "Hanya admin yang bisa membatalkan WO." };
    return CANCELLABLE.includes(from) ? { ok: true } : { ok: false, reason: "WO ini sudah tidak bisa dibatalkan." };
  }
  const rule = RULES[from].find((r) => r.to === to);
  if (!rule) return { ok: false, reason: `Tidak bisa dipindah dari ${WO_STATUS_LABEL[from]} ke ${WO_STATUS_LABEL[to]}.` };
  if (rule.roles === "STAFF" && role === "MEKANIK") return { ok: false, reason: "Langkah ini dilakukan admin." };
  return { ok: true };
}

/** Status tujuan yang bisa dipilih (untuk tombol). */
export function nextStatuses(from: WoStatus, role: Role, assigned: boolean): WoStatus[] {
  return [...RULES[from].map((r) => r.to), "CANCELLED" as const].filter((to) => checkWoTransition(from, to, role, { assigned }).ok);
}

export const WO_STATUS_LABEL: Record<WoStatus, string> = {
  QUEUED: "Antre",
  INSPECTING: "Diperiksa",
  AWAITING_APPROVAL: "Menunggu persetujuan",
  IN_PROGRESS: "Dikerjakan",
  WAITING_PARTS: "Menunggu part",
  QC: "Cek akhir",
  READY: "Siap diambil",
  DONE: "Selesai",
  CANCELLED: "Dibatalkan",
};

export const WO_STATUS_TONE: Record<WoStatus, "neutral" | "info" | "attention" | "ok" | "urgent"> = {
  QUEUED: "neutral",
  INSPECTING: "info",
  AWAITING_APPROVAL: "attention",
  IN_PROGRESS: "info",
  WAITING_PARTS: "attention",
  QC: "info",
  READY: "ok",
  DONE: "ok",
  CANCELLED: "neutral",
};

/** Kalimat status untuk pelanggan di /s/ (SPEC 7.3). */
export const WO_PUBLIC_SENTENCE: Record<WoStatus, string> = {
  QUEUED: "Mobil sudah diterima dan menunggu giliran",
  INSPECTING: "Sedang diperiksa mekanik",
  AWAITING_APPROVAL: "Menunggu persetujuanmu",
  IN_PROGRESS: "Sedang dikerjakan",
  WAITING_PARTS: "Menunggu part datang",
  QC: "Pengecekan akhir",
  READY: "Siap diambil",
  DONE: "Selesai",
  CANCELLED: "Dibatalkan",
};

/** Label tombol aksi untuk mode mekanik dan detail WO. */
export const WO_ACTION_LABEL: Partial<Record<WoStatus, string>> = {
  INSPECTING: "Mulai periksa",
  AWAITING_APPROVAL: "Minta persetujuan",
  IN_PROGRESS: "Mulai kerja",
  WAITING_PARTS: "Menunggu part",
  QC: "Selesai dikerjakan",
  READY: "Siap diambil",
  DONE: "Selesai, sudah diambil",
  CANCELLED: "Batalkan WO",
};

const DAY_MS = 24 * 60 * 60 * 1000;

/** Link /s/ berlaku sampai 90 hari setelah WO selesai (SPEC 4.2). */
export function woTokenExpiry(doneAt: Date): Date {
  return new Date(doneAt.getTime() + 90 * DAY_MS);
}

/** Waktu ringkas sejak status terakhir, mis. "12 mnt", "3 jam", "2 hari". */
export function sinceLabel(from: Date, now = new Date()): string {
  const min = Math.max(0, Math.floor((now.getTime() - from.getTime()) / 60000));
  if (min < 60) return `${min} mnt`;
  const hours = Math.floor(min / 60);
  if (hours < 24) return `${hours} jam`;
  return `${Math.floor(hours / 24)} hari`;
}
