import { CalendarDaysIcon, LayoutDashboardIcon, ScrollTextIcon, type LucideIcon } from "lucide-react";
import { can, type Permission, type Role } from "@/lib/rbac";

// Menu dashboard. Item baru ditambahkan saat fiturnya dibangun (lihat fase di SPEC 14),
// supaya tidak ada menu yang mengarah ke halaman kosong.

export type NavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
  permission: Permission;
  /** Kata kunci tambahan untuk command palette. */
  keywords?: string[];
};

export const NAV_ITEMS: NavItem[] = [
  { href: "/admin", label: "Hari Ini", icon: LayoutDashboardIcon, permission: "dashboard.view", keywords: ["beranda", "dashboard"] },
  { href: "/admin/booking", label: "Booking", icon: CalendarDaysIcon, permission: "booking.read", keywords: ["jadwal", "slot", "konfirmasi"] },
  { href: "/admin/audit", label: "Audit log", icon: ScrollTextIcon, permission: "audit.read", keywords: ["riwayat", "aktivitas"] },
];

export function navForRole(role: Role): NavItem[] {
  return NAV_ITEMS.filter((item) => can(role, item.permission));
}
