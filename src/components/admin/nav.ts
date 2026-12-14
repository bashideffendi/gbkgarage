import { BadgeCheckIcon, ContactIcon, BellRingIcon, MegaphoneIcon, MessageSquareQuoteIcon, UsersIcon, BoxesIcon, ChartNoAxesColumnIcon, LandmarkIcon, CalendarDaysIcon, FactoryIcon, HardHatIcon, LayoutDashboardIcon, PackageIcon, ReceiptIcon, ScrollTextIcon, SettingsIcon, ShoppingBagIcon, ShoppingCartIcon, TruckIcon, WrenchIcon, type LucideIcon } from "lucide-react";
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
  { href: "/admin/bengkel", label: "Bengkel", icon: WrenchIcon, permission: "wo.read", keywords: ["wo", "work order", "kanban", "papan", "check-in"] },
  { href: "/admin/mekanik", label: "Mode mekanik", icon: HardHatIcon, permission: "wo.work", keywords: ["tugas", "scan", "inspeksi"] },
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
  { href: "/admin/audit", label: "Audit log", icon: ScrollTextIcon, permission: "audit.read", keywords: ["riwayat", "aktivitas"] },
];

export function navForRole(role: Role): NavItem[] {
  return NAV_ITEMS.filter((item) => can(role, item.permission));
}
