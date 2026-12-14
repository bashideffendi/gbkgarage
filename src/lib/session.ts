import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { auth } from "./auth";
import { assertCan, ForbiddenError, ROLES, type AuthUser, type Permission, type Role } from "./rbac";

/** User yang sedang masuk (dicek ke DB setiap request), atau null. */
export const getCurrentUser = cache(async (): Promise<AuthUser | null> => {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return null;
  const user = session.user as typeof session.user & { role?: string; active?: boolean; mustChangePassword?: boolean };
  if (user.active === false) return null;
  const role = ROLES.includes(user.role as Role) ? (user.role as Role) : null;
  if (!role) return null;
  return { id: user.id, name: user.name, email: user.email, role, mustChangePassword: user.mustChangePassword === true };
});

/** Untuk halaman: belum masuk → diarahkan ke /masuk. */
export async function requireUser(nextPath?: string): Promise<AuthUser> {
  const user = await getCurrentUser();
  if (!user) redirect(nextPath ? `/masuk?next=${encodeURIComponent(nextPath)}` : "/masuk");
  return user;
}

/** Untuk server action dan route handler: lempar error kalau tidak berhak. */
export async function requirePermission(permission: Permission): Promise<AuthUser> {
  const user = await getCurrentUser();
  assertCan(user, permission);
  // Kata sandi sementara belum diganti: belum boleh mengubah data apa pun.
  if (user.mustChangePassword) throw new ForbiddenError(permission);
  return user;
}

export async function getClientIp(): Promise<string | null> {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || null;
}
