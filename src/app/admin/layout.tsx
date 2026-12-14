import type { Metadata } from "next";
import { AppSidebar } from "@/components/admin/app-sidebar";
import { CommandPalette } from "@/components/admin/command-palette";
import { NotificationBell } from "@/components/admin/notification-bell";
import { UserMenu } from "@/components/admin/user-menu";
import { SampleDataBanner } from "@/components/sample-banner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { SidebarInset, SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { requireUser } from "@/lib/session";
import { countMyUnread, listMyNotifications } from "@/modules/notify/queries";
import { getSampleFlags } from "@/modules/settings/queries";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

export const metadata: Metadata = {
  title: { default: "Dashboard", template: "%s · Dashboard GBK" },
  robots: { index: false, follow: false },
};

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
  const sidebarOpen = cookieStore.get("sidebar_state")?.value !== "false";

  return (
    <TooltipProvider delayDuration={300}>
      <SidebarProvider defaultOpen={sidebarOpen}>
        <AppSidebar role={user.role} />
        <SidebarInset className="min-w-0">
          <header data-admin-chrome className="sticky top-0 z-20 flex h-14 items-center gap-2 border-b bg-background/95 px-3 backdrop-blur-sm sm:px-4">
            <SidebarTrigger aria-label="Buka atau tutup menu" />
            <div aria-hidden className="mx-1 h-5 w-px bg-border" />
            <CommandPalette role={user.role} />
            <div className="ml-auto flex items-center gap-1">
              <NotificationBell
                unread={unread}
                items={notifications.map((n) => ({
                  ...n,
                  readAt: n.readAt?.toISOString() ?? null,
                  createdAt: n.createdAt.toISOString(),
                }))}
              />
              <UserMenu name={user.name} email={user.email} role={user.role} />
            </div>
          </header>
          <SampleDataBanner flags={flags} />
          <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6">{children}</main>
        </SidebarInset>
      </SidebarProvider>
    </TooltipProvider>
  );
}
