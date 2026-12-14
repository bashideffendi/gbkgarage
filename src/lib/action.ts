import { z } from "zod";
import { audit, type AuditEntry } from "./audit";
import { db, type Tx } from "./db";
import { ForbiddenError, UnauthorizedError, type AuthUser, type Permission } from "./rbac";
import { UserFacingError } from "./errors";
import { getClientIp, requirePermission } from "./session";
import { deliverPush, type Note } from "@/modules/notify/service";

// Pola wajib setiap mutasi (CLAUDE.md aturan 5): Zod → requirePermission() → transaksi → audit().

export type ActionResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: string; fieldErrors?: Record<string, string[] | undefined> };

export { UserFacingError };

type RunOutput<T> = {
  result: T;
  /** Wajib diisi untuk mutasi data bisnis. `null` hanya untuk state UI (mis. tandai notifikasi dibaca). */
  audit: Omit<AuditEntry, "actorId" | "ip"> | null;
  /** Notifikasi yang dibuat di transaksi (notifyRoles); push dikirim setelah commit. */
  push?: Note | Note[] | null;
};

export async function runAction<S extends z.ZodType, T>(opts: {
  input: unknown;
  schema: S;
  permission: Permission;
  run: (ctx: { tx: Tx; data: z.infer<S>; user: AuthUser }) => Promise<RunOutput<T>>;
  /** Batas waktu transaksi (ms). Default Prisma 5 detik; naikkan hanya untuk aksi massal (impor). */
  timeoutMs?: number;
}): Promise<ActionResult<T>> {
  const parsed = opts.schema.safeParse(opts.input);
  if (!parsed.success) {
    return {
      ok: false,
      error: "Periksa lagi isian yang ditandai.",
      fieldErrors: z.flattenError(parsed.error).fieldErrors as Record<string, string[] | undefined>,
    };
  }

  try {
    const user = await requirePermission(opts.permission);
    const ip = await getClientIp();
    let push: RunOutput<T>["push"] = null;
    const data = await db.$transaction(async (tx) => {
      const out = await opts.run({ tx, data: parsed.data, user });
      if (out.audit) await audit(tx, { ...out.audit, actorId: user.id, ip });
      push = out.push ?? null;
      return out.result;
    }, opts.timeoutMs ? { timeout: opts.timeoutMs, maxWait: 10_000 } : undefined);
    if (push) await deliverPush(push);
    return { ok: true, data };
  } catch (error) {
    if (error instanceof UnauthorizedError) return { ok: false, error: "Sesi berakhir. Masuk lagi untuk melanjutkan." };
    if (error instanceof ForbiddenError) return { ok: false, error: "Peranmu tidak punya akses untuk tindakan ini." };
    if (error instanceof UserFacingError) return { ok: false, error: error.message };
    console.error("[action]", error);
    return { ok: false, error: "Terjadi kesalahan di server. Coba lagi." };
  }
}
