import { db } from "@/lib/db";
import { can, type AuthUser } from "@/lib/rbac";

/** Ringkasan untuk "Hari Ini". MEKANIK tidak melihat data pelanggan → null. */
export async function getTodaySummary(user: AuthUser) {
  if (!can(user.role, "customer.read")) return null;
  const [customers, vehicles] = await Promise.all([db.customer.count(), db.vehicle.count()]);
  return { customers, vehicles };
}
