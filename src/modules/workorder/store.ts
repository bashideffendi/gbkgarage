import type { Db, Tx } from "@/lib/db";
import { UserFacingError } from "@/lib/errors";
import type { AuthUser } from "@/lib/rbac";
import type { WorkOrderEventType, WorkOrderStatus } from "@/generated/prisma/client";

/** WO + apakah user ditugaskan. MEKANIK hanya boleh WO yang ditugaskan (SPEC 3). */
export async function loadWoForUser(client: Tx | Db, woId: string, user: AuthUser) {
  const wo = await client.workOrder.findUnique({
    where: { id: woId },
    select: { id: true, code: true, status: true, customerId: true, vehicleId: true, token: true, mechanics: { select: { userId: true } } },
  });
  if (!wo) throw new UserFacingError("WO tidak ditemukan.");
  const assigned = wo.mechanics.some((m) => m.userId === user.id);
  if (user.role === "MEKANIK" && !assigned) throw new UserFacingError("WO ini tidak ditugaskan ke kamu.");
  return { ...wo, assigned };
}

/** Kunci baris WO dalam transaksi (mencegah dua perubahan status bersamaan). */
export async function lockWo(tx: Tx, woId: string) {
  await tx.$queryRaw`SELECT id FROM work_order WHERE id = ${woId} FOR UPDATE`;
}

export async function addWoEvent(
  tx: Tx,
  input: { workOrderId: string; type: WorkOrderEventType; actorId: string | null; note?: string | null; isPublic?: boolean; fromStatus?: WorkOrderStatus; toStatus?: WorkOrderStatus },
) {
  await tx.workOrderEvent.create({
    data: {
      workOrderId: input.workOrderId,
      type: input.type,
      actorId: input.actorId,
      note: input.note ?? null,
      isPublic: input.isPublic ?? false,
      fromStatus: input.fromStatus,
      toStatus: input.toStatus,
    },
  });
}
