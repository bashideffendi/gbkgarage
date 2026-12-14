// Izin per peran (SPEC bagian 3). Fungsi di sini murni, supaya mudah diuji.
// Pengecekan sesi ada di lib/session.ts. Izin baru ditambahkan per fase.

export const ROLES = ["OWNER", "ADMIN", "MEKANIK"] as const;
export type Role = (typeof ROLES)[number];

const ALL: readonly Role[] = ROLES;
const OWNER_ADMIN: readonly Role[] = ["OWNER", "ADMIN"];
const OWNER_ONLY: readonly Role[] = ["OWNER"];

export const PERMISSIONS = {
  "dashboard.view": ALL,
  "customer.read": OWNER_ADMIN,
  "customer.write": OWNER_ADMIN,
  /** Daftar booking lengkap (nama, nomor HP) dan aksi booking. */
  "booking.read": OWNER_ADMIN,
  "booking.write": OWNER_ADMIN,
  /** Jadwal booking hari ini tanpa data kontak (MEKANIK). */
  "booking.today": ALL,
  /** Kirim WA ke pelanggan dan catat di WaLog. */
  "wa.send": OWNER_ADMIN,
  /** Moderasi ulasan (tayang/sembunyikan). */
  "review.moderate": OWNER_ADMIN,
  /** Anonimkan pelanggan (SPEC 10.4). */
  "customer.anonymize": OWNER_ONLY,
  /** WO: lihat (MEKANIK hanya yang ditugaskan, difilter di query). */
  "wo.read": ALL,
  /** WO: check-in, tugaskan mekanik, batalkan, Cek akhir → Siap diambil. */
  "wo.manage": OWNER_ADMIN,
  /** WO: ubah status, catatan, foto, inspeksi (MEKANIK hanya WO yang ditugaskan). */
  "wo.work": ALL,
  /** Estimasi: beri harga, kirim, catat persetujuan lisan. */
  "estimate.price": OWNER_ADMIN,
  /** Estimasi: usulkan item tanpa harga. */
  "estimate.propose": ALL,
  /** Harga jual jasa/part (tidak ditampilkan ke MEKANIK). */
  "price.read": OWNER_ADMIN,
  "catalog.read": ALL,
  "catalog.write": OWNER_ADMIN,
  /** Penyesuaian stok manual. */
  "stock.adjust": OWNER_ONLY,
  /** Ambil part untuk WO (scan). */
  "stock.pick": ALL,
  "media.upload": ALL,
  /** Nota: lihat, susun, terbitkan, diskon (ADMIN dibatasi persen di service). */
  "invoice.read": OWNER_ADMIN,
  "invoice.write": OWNER_ADMIN,
  /** Nota: batalkan (void). */
  "invoice.void": OWNER_ONLY,
  /** Pembayaran: catat, verifikasi bukti bayar. */
  "payment.write": OWNER_ADMIN,
  /** Penjualan langsung di kasir. */
  "counter.sell": OWNER_ADMIN,
  /** Impor stok awal dari CSV. */
  "stock.import": OWNER_ONLY,
  /** Pesanan toko: isi ongkir, proses, kirim, batalkan sebelum lunas. */
  "order.manage": OWNER_ADMIN,
  /** Stok: lihat mutasi dan reservasi aktif. */
  "stock.read": OWNER_ADMIN,
  /** Opname: mulai, hitung, ajukan selisih. */
  "stock.opname": OWNER_ADMIN,
  /** Opname: setujui selisih menjadi mutasi stok. */
  "opname.approve": OWNER_ONLY,
  /** Supplier & pembelian stok (berisi harga modal, T11). */
  "purchase.manage": OWNER_ONLY,
  "settings.business": OWNER_ADMIN,
  "settings.sensitive": OWNER_ONLY,
  "users.manage": OWNER_ONLY,
  "audit.read": OWNER_ONLY,
  "cost.read": OWNER_ONLY,
  "finance.read": OWNER_ONLY,
  /** Akun kas, pengeluaran, transfer antar akun, penyesuaian saldo. */
  "finance.write": OWNER_ONLY,
  /** Analitik operasional (jumlah, waktu, rasio). Tab keuangan memakai finance.read. */
  "analytics.read": OWNER_ADMIN,
  // SDM (F7): absen diri sendiri semua peran; kelola absensi OWNER/ADMIN; gaji, komisi, kasbon hanya OWNER.
  "hr.self": ALL,
  "hr.attendance": OWNER_ADMIN,
  "hr.payroll": OWNER_ONLY,
} as const satisfies Record<string, readonly Role[]>;

export type Permission = keyof typeof PERMISSIONS;

export function can(role: Role, permission: Permission): boolean {
  return (PERMISSIONS[permission] as readonly Role[]).includes(role);
}

export class UnauthorizedError extends Error {
  constructor() {
    super("Harus masuk terlebih dahulu.");
    this.name = "UnauthorizedError";
  }
}

export class ForbiddenError extends Error {
  constructor(public readonly permission: Permission) {
    super("Tidak punya akses untuk tindakan ini.");
    this.name = "ForbiddenError";
  }
}

export type AuthUser = { id: string; name: string; email: string; role: Role; mustChangePassword?: boolean };

/** Lempar error kalau user tidak ada atau perannya tidak punya izin. */
export function assertCan(user: AuthUser | null, permission: Permission): asserts user is AuthUser {
  if (!user) throw new UnauthorizedError();
  if (!can(user.role, permission)) throw new ForbiddenError(permission);
}
