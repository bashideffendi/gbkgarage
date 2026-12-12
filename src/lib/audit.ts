import type { Prisma } from "@/generated/prisma/client";
import type { Db, Tx } from "./db";

// Setiap mutasi ditutup dengan audit() di dalam transaksi yang sama (CLAUDE.md aturan 5).

export type AuditEntry = {
  actorId: string | null;
  action: string; // mis. "customer.create"
  entity: string; // mis. "customer"
  entityId?: string | null;
  diff?: Prisma.InputJsonValue;
  ip?: string | null;
};

export async function audit(client: Tx | Db, entry: AuditEntry): Promise<void> {
  await client.auditLog.create({
    data: {
      actorId: entry.actorId,
      action: entry.action,
      entity: entry.entity,
      entityId: entry.entityId ?? null,
      diff: entry.diff,
      ip: entry.ip ?? null,
    },
  });
}

type Plain = Record<string, unknown>;

/** Field yang berubah saja: { field: [sebelum, sesudah] }. Dipakai untuk kolom diff audit. */
export function diffFields(before: Plain, after: Plain): Record<string, [unknown, unknown]> {
  const changes: Record<string, [unknown, unknown]> = {};
  for (const key of new Set([...Object.keys(before), ...Object.keys(after)])) {
    const a = before[key];
    const b = after[key];
    if (JSON.stringify(a) !== JSON.stringify(b)) changes[key] = [a ?? null, b ?? null];
  }
  return changes;
}
