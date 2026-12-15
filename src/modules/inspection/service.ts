import { z } from "zod";

// Inspeksi digital dan estimasi (SPEC 6.4). Murni, diuji di tests/unit/inspection-service.test.ts.

export const INSPECTION_STATUSES = ["OK", "ATTENTION", "URGENT", "NOT_CHECKED"] as const;
export type InspectionStatusKey = (typeof INSPECTION_STATUSES)[number];

export const INSPECTION_STATUS_LABEL: Record<InspectionStatusKey, string> = {
  OK: "Baik",
  ATTENTION: "Perlu perhatian",
  URGENT: "Segera ditangani",
  NOT_CHECKED: "Tidak dicek",
};
export const INSPECTION_STATUS_TONE = { OK: "ok", ATTENTION: "attention", URGENT: "urgent", NOT_CHECKED: "neutral" } as const;

export const MAX_PHOTOS_PER_ITEM = 4;

export const inspectionTemplateSchema = z.object({
  version: z.number().int().min(1),
  groups: z
    .array(
      z.object({
        name: z.string().min(1).max(60),
        items: z.array(z.object({ label: z.string().min(1).max(80), measurement: z.string().max(40).optional() })).min(1),
      }),
    )
    .min(1),
});
export type InspectionTemplate = z.infer<typeof inspectionTemplateSchema>;

/**
 * Isi awal template [asumsi SPEC 6.4]. Bisa diganti OWNER lewat Setting `inspection.template`.
 * Versi 2 (D120): item khas Sirion dari riset (karet support shock, engine mounting, oli transmisi, recall
 * pompa bensin 2018–2019) dan nama item dalam Title Case.
 */
export const DEFAULT_INSPECTION_TEMPLATE: InspectionTemplate = {
  version: 2,
  groups: [
    {
      name: "Mesin & Oli",
      items: [
        { label: "Oli Mesin" },
        { label: "Kebocoran Oli" },
        { label: "Belt & Tensioner" },
        { label: "Filter Udara" },
        { label: "Engine Mounting" },
        { label: "Oli Transmisi (Manual, AT, atau CVT)" },
      ],
    },
    { name: "Pendinginan", items: [{ label: "Air Radiator" }, { label: "Selang Radiator" }, { label: "Kipas Radiator" }] },
    { name: "Rem", items: [{ label: "Kampas Rem Depan", measurement: "mm" }, { label: "Kampas Rem Belakang", measurement: "mm" }, { label: "Minyak Rem" }] },
    {
      name: "Kaki-Kaki & Suspensi",
      items: [{ label: "Karet Support Shock Depan" }, { label: "Shock Absorber" }, { label: "Tie Rod & Ball Joint" }, { label: "Karet Boot As Roda" }],
    },
    {
      name: "Ban",
      items: [
        { label: "Ban Depan Kiri", measurement: "mm alur" },
        { label: "Ban Depan Kanan", measurement: "mm alur" },
        { label: "Ban Belakang Kiri", measurement: "mm alur" },
        { label: "Ban Belakang Kanan", measurement: "mm alur" },
      ],
    },
    { name: "Kelistrikan & Aki", items: [{ label: "Aki", measurement: "volt" }, { label: "Lampu Depan & Belakang" }, { label: "Klakson & Wiper" }] },
    { name: "AC", items: [{ label: "Suhu Udara Keluar", measurement: "°C" }, { label: "Filter Kabin" }] },
    { name: "Bodi & Lampu", items: [{ label: "Lampu Sein & Rem" }, { label: "Kaca & Spion" }] },
    { name: "Recall", items: [{ label: "Recall Pompa Bensin (Produksi Jan 2018–Sep 2019)" }] },
  ],
};

/** Baris InspectionItem dari template. */
export function itemsFromTemplate(template: InspectionTemplate) {
  let sortOrder = 0;
  return template.groups.flatMap((g) => g.items.map((i) => ({ group: g.name, label: i.label, sortOrder: sortOrder++ })));
}

export type InspectionSummary = { ok: number; attention: number; urgent: number; notChecked: number; total: number };

export function summarizeInspection(items: Array<{ status: InspectionStatusKey }>): InspectionSummary {
  const s = { ok: 0, attention: 0, urgent: 0, notChecked: 0, total: items.length };
  for (const i of items) {
    if (i.status === "OK") s.ok++;
    else if (i.status === "ATTENTION") s.attention++;
    else if (i.status === "URGENT") s.urgent++;
    else s.notChecked++;
  }
  return s;
}

// ── Estimasi ──

export type EstimateLine = {
  id: string;
  qty: number;
  unitPrice: number | null;
  decision: "PENDING" | "APPROVED" | "DECLINED";
  priority?: "URGENT" | "RECOMMENDED";
};

export function lineTotal(line: { qty: number; unitPrice: number | null }): number {
  return (line.unitPrice ?? 0) * line.qty;
}

export function estimateTotals(lines: EstimateLine[]) {
  let total = 0;
  let approved = 0;
  let declined = 0;
  for (const l of lines) {
    const t = lineTotal(l);
    total += t;
    if (l.decision === "APPROVED") approved += t;
    if (l.decision === "DECLINED") declined += t;
  }
  return { total, approved, declined, approvedCount: lines.filter((l) => l.decision === "APPROVED").length };
}

/** Estimasi siap dikirim: minimal satu item dan semua item sudah berharga. */
export function sendBlocker(lines: Array<{ unitPrice: number | null; qty: number }>): string | null {
  if (lines.length === 0) return "Tambahkan minimal satu pekerjaan atau part.";
  if (lines.some((l) => l.unitPrice === null)) return "Masih ada usulan mekanik yang belum diberi harga.";
  if (lines.some((l) => l.qty < 1)) return "Jumlah setiap item minimal 1.";
  return null;
}

/**
 * Keputusan pelanggan: item yang dicentang APPROVED, sisanya DECLINED.
 * Id yang bukan milik estimasi ini ditolak (tidak boleh menyetujui item lain).
 */
export function decide(lineIds: string[], approvedIds: string[]): { ok: true; decisions: Map<string, "APPROVED" | "DECLINED"> } | { ok: false; reason: string } {
  const known = new Set(lineIds);
  for (const id of approvedIds) if (!known.has(id)) return { ok: false, reason: "Ada pekerjaan yang tidak dikenal. Muat ulang halaman." };
  const approved = new Set(approvedIds);
  return { ok: true, decisions: new Map(lineIds.map((id) => [id, approved.has(id) ? "APPROVED" : "DECLINED"])) };
}

/** Kalimat konfirmasi di /s/ (SPEC 7.3). */
export function approvalSentence(count: number, totalText: string): string {
  if (count === 0) return "Tolak semua pekerjaan yang disarankan? Mobil hanya dikerjakan sesuai pesanan awal.";
  return `Setujui ${count} pekerjaan senilai ${totalText}? Pekerjaan yang tidak dicentang tidak dikerjakan.`;
}
