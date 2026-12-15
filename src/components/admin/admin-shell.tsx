import Link from "next/link";
import { AppSidebar } from "@/components/admin/app-sidebar";
import { CommandPalette } from "@/components/admin/command-palette";
import { MobileTabBar } from "@/components/admin/mobile-nav";
import { NotificationBell } from "@/components/admin/notification-bell";
import { UserMenu } from "@/components/admin/user-menu";
import { Logo } from "@/components/brand/logo";
import { SampleDataBanner } from "@/components/sample-banner";
import { SidebarInset, SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { TooltipProvider } from "@/components/ui/tooltip";
import { siteConfig } from "@/config/site";
import type { Role } from "@/lib/rbac";

/**
 * Kerangka dashboard: sidebar + header di layar lebar; di HP header ringkas + tab bar bawah (D119).
 * Dipisah dari layout supaya data (sesi, notifikasi) tetap diambil di layout.
 */
export function AdminShell({
  role,
  name,
  email,
  unread,
  notifications,
  flags,
  sidebarOpen,
  children,
}: {
  role: Role;
  name: string;
  email: string;
  unread: number;
  notifications: React.ComponentProps<typeof NotificationBell>["items"];
  flags: React.ComponentProps<typeof SampleDataBanner>["flags"];
  sidebarOpen: boolean;
  children: React.ReactNode;
}) {
  return (
    <TooltipProvider delayDuration={300}>
      <SidebarProvider defaultOpen={sidebarOpen}>
        <AppSidebar role={role} />
        <SidebarInset className="min-w-0">
          <header
            data-admin-chrome
            className="sticky top-0 z-20 flex h-[calc(3.5rem+env(safe-area-inset-top))] items-center gap-2 border-b bg-background/95 px-3 pt-[env(safe-area-inset-top)] backdrop-blur-md sm:px-4"
          >
            {/* HP: logo di kiri, navigasi lewat tab bar bawah. Layar lebar: tombol sidebar. */}
            <Link
              href="/admin"
              aria-label={`${siteConfig.name}, Hari Ini`}
              className="rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring md:hidden"
            >
              <Logo className="h-8" title={siteConfig.name} />
            </Link>
            <SidebarTrigger aria-label="Buka atau tutup menu" className="hidden md:inline-flex" />
            <div aria-hidden className="mx-1 hidden h-5 w-px bg-border md:block" />
            <div className="ml-auto md:ml-0">
              <CommandPalette role={role} />
            </div>
            <div className="flex items-center gap-1 md:ml-auto">
              <NotificationBell unread={unread} items={notifications} />
              <UserMenu name={name} email={email} role={role} />
            </div>
          </header>
          <SampleDataBanner flags={flags} />
          <main className="mx-auto w-full max-w-6xl flex-1 px-4 pt-4 pb-[calc(6rem+env(safe-area-inset-bottom))] sm:px-6 md:py-6">
            {children}
          </main>
          <MobileTabBar role={role} />
        </SidebarInset>
      </SidebarProvider>
    </TooltipProvider>
  );
}
