import { z } from "zod";
import { audit, type AuditEntry } from "./audit";
import { db, type Tx } from "./db";
import { ForbiddenError, UnauthorizedError, type AuthUser, type Permission } from "./rbac";
import { getClientIp, requirePermission } from "./session";

// Pola wajib setiap mutasi (CLAUDE.md aturan 5): Zod → requirePermission() → transaksi → audit().

export type ActionResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: string; fieldErrors?: Record<string, string[] | undefined> };

/** Kesalahan bisnis yang pesannya aman ditampilkan ke pengguna. */
export class UserFacingError extends Error {}

type RunOutput<T> = {
  result: T;
  /** Wajib diisi untuk mutasi data bisnis. `null` hanya untuk state UI (mis. tandai notifikasi dibaca). */
  audit: Omit<AuditEntry, "actorId" | "ip"> | null;
};

export async function runAction<S extends z.ZodType, T>(opts: {
  input: unknown;
  schema: S;
  permission: Permission;
  run: (ctx: { tx: Tx; data: z.infer<S>; user: AuthUser }) => Promise<RunOutput<T>>;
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
    const data = await db.$transaction(async (tx) => {
      const out = await opts.run({ tx, data: parsed.data, user });
      if (out.audit) await audit(tx, { ...out.audit, actorId: user.id, ip });
      return out.result;
    });
    return { ok: true, data };
  } catch (error) {
    if (error instanceof UnauthorizedError) return { ok: false, error: "Sesi berakhir. Masuk lagi untuk melanjutkan." };
    if (error instanceof ForbiddenError) return { ok: false, error: "Peranmu tidak punya akses untuk tindakan ini." };
    if (error instanceof UserFacingError) return { ok: false, error: error.message };
    console.error("[action]", error);
    return { ok: false, error: "Terjadi kesalahan di server. Coba lagi." };
  }
}
