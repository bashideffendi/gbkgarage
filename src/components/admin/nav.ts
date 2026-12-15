import { BadgeCheckIcon, ContactIcon, BellRingIcon, MegaphoneIcon, MessageSquareQuoteIcon, UsersIcon, BoxesIcon, ChartNoAxesColumnIcon, LandmarkIcon, CalendarDaysIcon, FactoryIcon, HardHatIcon, LayoutDashboardIcon, PackageIcon, ReceiptIcon, ScrollTextIcon, SettingsIcon, ShoppingBagIcon, ShoppingCartIcon, TruckIcon, WrenchIcon, type LucideIcon } from "lucide-react";
import { can, type Permission, type Role } from "@/lib/rbac";

// Menu dashboard. Item baru ditambahkan saat fiturnya dibangun (lihat fase di SPEC 14),
// supaya tidak ada menu yang mengarah ke halaman kosong.

export type NavItem = {
  href: string;
  label: string;
  /** Label pendek untuk tab bar dan menu di HP. */
  shortLabel?: string;
  icon: LucideIcon;
  permission: Permission;
  /** Kata kunci tambahan untuk command palette. */
  keywords?: string[];
};

/** Kelompok menu di sidebar, urut seperti alur kerja bengkel. */
export const NAV_GROUPS = [
  { id: "ops", label: "Operasional", hrefs: ["/admin", "/admin/booking", "/admin/bengkel", "/admin/mekanik", "/admin/kasir"] },
  { id: "sales", label: "Penjualan", hrefs: ["/admin/nota", "/admin/pembayaran", "/admin/pesanan"] },
  { id: "crm", label: "Pelanggan", hrefs: ["/admin/pelanggan", "/admin/pengingat", "/admin/kampanye", "/admin/ulasan"] },
  { id: "inv", label: "Inventori", hrefs: ["/admin/katalog", "/admin/stok", "/admin/pembelian", "/admin/supplier"] },
  { id: "biz", label: "Bisnis", hrefs: ["/admin/keuangan", "/admin/analitik", "/admin/tim"] },
  { id: "sys", label: "Sistem", hrefs: ["/admin/pengaturan", "/admin/audit"] },
] as const;

export const NAV_ITEMS: NavItem[] = [
  { href: "/admin", label: "Hari Ini", icon: LayoutDashboardIcon, permission: "dashboard.view", keywords: ["beranda", "dashboard"] },
  { href: "/admin/booking", label: "Booking", icon: CalendarDaysIcon, permission: "booking.read", keywords: ["jadwal", "slot", "konfirmasi"] },
  { href: "/admin/bengkel", label: "Bengkel", icon: WrenchIcon, permission: "wo.read", keywords: ["wo", "work order", "kanban", "papan", "check-in"] },
  { href: "/admin/mekanik", label: "Mode Mekanik", shortLabel: "Mekanik", icon: HardHatIcon, permission: "wo.work", keywords: ["tugas", "scan", "inspeksi"] },
  { href: "/admin/kasir", label: "Kasir", icon: ShoppingCartIcon, permission: "counter.sell", keywords: ["jual", "pos", "barcode", "penjualan"] },
  { href: "/admin/nota", label: "Nota", icon: ReceiptIcon, permission: "invoice.read", keywords: ["invoice", "tagihan", "piutang", "cetak"] },
  { href: "/admin/pembayaran", label: "Pembayaran", icon: BadgeCheckIcon, permission: "payment.write", keywords: ["bukti bayar", "transfer", "qris", "verifikasi"] },
  { href: "/admin/pesanan", label: "Pesanan", icon: ShoppingBagIcon, permission: "order.manage", keywords: ["toko", "order", "ongkir", "resi", "kirim"] },
  { href: "/admin/pelanggan", label: "Pelanggan", icon: UsersIcon, permission: "customer.read", keywords: ["crm", "customer", "kontak", "segmen", "poin"] },
  { href: "/admin/pengingat", label: "Pengingat", icon: BellRingIcon, permission: "wa.send", keywords: ["reminder", "servis berkala", "tindak lanjut", "follow up"] },
  { href: "/admin/kampanye", label: "Kampanye", icon: MegaphoneIcon, permission: "wa.send", keywords: ["broadcast", "promo", "wa massal"] },
  { href: "/admin/ulasan", label: "Ulasan", icon: MessageSquareQuoteIcon, permission: "review.moderate", keywords: ["review", "rating", "testimoni", "moderasi"] },
  { href: "/admin/katalog", label: "Katalog", icon: PackageIcon, permission: "catalog.write", keywords: ["jasa", "part", "produk", "harga"] },
  { href: "/admin/stok", label: "Stok", icon: BoxesIcon, permission: "stock.read", keywords: ["mutasi", "opname", "reservasi", "minimum"] },
  { href: "/admin/pembelian", label: "Pembelian", icon: TruckIcon, permission: "purchase.manage", keywords: ["beli", "restock", "harga modal"] },
  { href: "/admin/supplier", label: "Supplier", icon: FactoryIcon, permission: "purchase.manage", keywords: ["pemasok", "distributor"] },
  { href: "/admin/keuangan", label: "Keuangan", icon: LandmarkIcon, permission: "finance.read", keywords: ["laba rugi", "kas", "pengeluaran", "piutang", "transfer", "akun", "ekspor"] },
  { href: "/admin/analitik", label: "Analitik", icon: ChartNoAxesColumnIcon, permission: "analytics.read", keywords: ["grafik", "statistik", "laporan", "kpi"] },
  { href: "/admin/tim", label: "Tim", icon: ContactIcon, permission: "hr.self", keywords: ["absensi", "absen", "karyawan", "gaji", "kasbon", "slip", "sdm"] },
  { href: "/admin/pengaturan", label: "Pengaturan", icon: SettingsIcon, permission: "settings.business", keywords: ["profil", "jam buka", "jadwal", "rekening", "qris", "template wa", "pengguna", "akun", "kata sandi", "generasi", "loyalti"] },
  { href: "/admin/audit", label: "Audit Log", icon: ScrollTextIcon, permission: "audit.read", keywords: ["riwayat", "aktivitas"] },
];

/** Tab bar bawah di HP (D119): maksimal 4 halaman utama per peran, sisanya lewat tab "Menu". */
const MOBILE_TABS: Record<Role, readonly string[]> = {
  OWNER: ["/admin", "/admin/booking", "/admin/bengkel", "/admin/nota"],
  ADMIN: ["/admin", "/admin/booking", "/admin/bengkel", "/admin/nota"],
  MEKANIK: ["/admin", "/admin/mekanik", "/admin/bengkel", "/admin/tim"],
};

export function isNavActive(pathname: string, href: string): boolean {
  return href === "/admin" ? pathname === "/admin" : pathname === href || pathname.startsWith(`${href}/`);
}

export function mobileTabsForRole(role: Role): NavItem[] {
  const items = navForRole(role);
  return MOBILE_TABS[role].map((h) => items.find((i) => i.href === h)).filter((i): i is NavItem => Boolean(i));
}

export function navForRole(role: Role): NavItem[] {
  return NAV_ITEMS.filter((item) => can(role, item.permission));
}

/** Menu per kelompok; kelompok tanpa item yang boleh diakses tidak ditampilkan. */
export function navGroupsForRole(role: Role): { id: string; label: string; items: NavItem[] }[] {
  const items = navForRole(role);
  return NAV_GROUPS.map((g) => ({
    id: g.id,
    label: g.label,
    items: g.hrefs.map((h) => items.find((i) => i.href === h)).filter((i): i is NavItem => Boolean(i)),
  })).filter((g) => g.items.length > 0);
}
