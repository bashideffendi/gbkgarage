import type { Metadata, Viewport } from "next";
import { AdminShell } from "@/components/admin/admin-shell";
import { requireUser } from "@/lib/session";
import { countMyUnread, listMyNotifications } from "@/modules/notify/queries";
import { getSampleFlags } from "@/modules/settings/queries";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

export const metadata: Metadata = {
  title: { default: "Dashboard", template: "%s · Dashboard GBK" },
  robots: { index: false, follow: false },
};

// Layar penuh saat dipasang sebagai aplikasi; jarak aman (notch, garis home) diatur lewat env(safe-area-inset-*) (D119).
export const viewport: Viewport = { viewportFit: "cover" };

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser("/admin");
  // Akun baru atau yang disetel ulang wajib mengganti kata sandi sementara dulu (SPEC 10.1).
  if (user.mustChangePassword) redirect("/ganti-sandi");
  const [flags, notifications, unread, cookieStore] = await Promise.all([
    getSampleFlags(),
    listMyNotifications(user),
    countMyUnread(user),
    cookies(),
  ]);

  return (
    <AdminShell
      role={user.role}
      name={user.name}
      email={user.email}
      unread={unread}
      notifications={notifications.map((n) => ({
        ...n,
        readAt: n.readAt?.toISOString() ?? null,
        createdAt: n.createdAt.toISOString(),
      }))}
      flags={flags}
      sidebarOpen={cookieStore.get("sidebar_state")?.value !== "false"}
    >
      {children}
    </AdminShell>
  );
}
