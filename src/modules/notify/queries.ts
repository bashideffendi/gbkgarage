import { db } from "@/lib/db";
import { assertCan, type AuthUser } from "@/lib/rbac";

export async function listMyNotifications(user: AuthUser, limit = 20) {
  assertCan(user, "dashboard.view");
  return db.notification.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: "desc" },
    take: Math.min(limit, 50),
    select: { id: true, title: true, body: true, href: true, readAt: true, createdAt: true },
  });
}

export async function countMyUnread(user: AuthUser): Promise<number> {
  assertCan(user, "dashboard.view");
  return db.notification.count({ where: { userId: user.id, readAt: null } });
}
