# CLAUDE.md — Sistem GBK Garage

## Konteks
- **GBK Garage Sirioners**: bengkel mobil spesialis Daihatsu Sirion di Kartasura, Sukoharjo, Jawa Tengah.
- Satu aplikasi Next.js berisi: **website publik + toko sparepart + portal pelanggan (lewat link) + dashboard tim**.
- Spesifikasi lengkap ada di **`docs/SPEC.md`**. Baca bagian yang relevan sebelum mengerjakan fitur apa pun.

## Filosofi produk: bisnisnya sederhana, aplikasinya premium
- **Sederhana di bisnis.** Tidak ada payment gateway: pelanggan membayar tunai, transfer, atau QRIS statis lalu mengunggah bukti bayar.
  Tidak ada WhatsApp API berbayar: pesan ke pelanggan lewat link `wa.me`, dan notifikasi ke tim lewat Web Push (gratis).
  Tidak ada layanan berbayar apa pun. **Biaya hanya domain.**
- **Premium di aplikasi.** UX setara software bengkel kelas atas: booking berbasis slot, lacak servis real-time,
  inspeksi digital berfoto, persetujuan estimasi online, papan Kanban, mode mekanik di HP, analitik, dan CRM.
- **Standar rasa premium di setiap layar:**
  - skeleton saat loading;
  - empty state yang mengarahkan ke aksi berikutnya;
  - optimistic update dan toast;
  - animasi halus (secukupnya);
  - responsif dari 360px sampai desktop;
  - dark mode di dashboard;
  - shortcut keyboard dan command palette (⌘K / Ctrl+K).

## Batasan hosting (Railway Free plan), wajib dipatuhi
- Deploy Next.js sebagai service tipe **Website**. Di Free plan, custom domain hanya bisa dipasang di service tipe Website, maksimal 1.
  Pakai satu domain (mis. `gbkgarage.id`). Dashboard ada di `/admin`, dan portal pelanggan memakai path pendek (`/s/...`, `/o/...`).
- Maksimal 3 service: `web` + `postgres` + 1 bucket (foto). RAM 0,5 GB per service.
- Service dan database **tidur saat sepi**, lalu bangun saat ada request. Konsekuensinya:
  - jangan menyimpan state di memori;
  - halaman publik dibuat static/ISR dan di-`revalidatePath` setelah data diubah dari admin;
  - "real-time" memakai polling 15–30 detik, bukan WebSocket.
- **Tidak ada cron di Free plan.** Tugas terjadwal dijalankan oleh GitHub Actions (`.github/workflows/`)
  yang memanggil `/api/cron/*` dengan header `CRON_SECRET`.
- **Tidak boleh ada Puppeteer/Chromium** (RAM tidak cukup). PDF dibuat dari halaman cetak (print CSS) + "Simpan sebagai PDF" di browser.
- **Foto tidak boleh disimpan di database** (volume DB 0,5 GB). Simpan di bucket (S3 API), dan kompres ke WebP ≤ 200 KB di browser sebelum upload.
- Kredit $5/bulan: jaga aplikasi tetap ringan. Hindari dependency besar dan query berat yang berulang.

## Stack
| Kebutuhan | Pilihan |
|---|---|
| Framework | Next.js (App Router) + TypeScript strict |
| UI | Tailwind CSS + shadcn/ui, Motion (animasi seperlunya), lucide-react |
| Form & validasi | react-hook-form + Zod |
| Tabel & grafik | TanStack Table, Recharts (komponen chart shadcn) |
| Interaksi | dnd-kit (Kanban), cmdk (command palette) |
| Data | Prisma + PostgreSQL |
| Auth | Better Auth (email + password), peran `OWNER` / `ADMIN` / `MEKANIK` |
| PWA & push | Serwist (service worker) + `web-push` (VAPID) |
| QR & barcode | `qrcode` (generate), `@zxing/browser` (scan pakai kamera HP) |
| Storage | `@aws-sdk/client-s3` ke bucket Railway (presigned URL) |
| Tanggal | date-fns (locale `id`), zona waktu Asia/Jakarta |
| Test | Vitest (unit) + Playwright (alur kritis) |
| Package manager | pnpm |

## Struktur folder
```
src/
  app/(public)/          # website & toko
  app/(portal)/          # halaman bertoken untuk pelanggan: /b /s /o /k /r
  app/admin/             # dashboard tim (wajib login)
  app/api/               # ongkir, upload-sign, push, cron, export
  modules/<domain>/      # booking, workorder, inspection, catalog, inventory, order,
                         # finance, crm, loyalty, hr, content, notify, settings
    service.ts           # logika bisnis murni (wajib ada unit test)
    actions.ts           # server actions: Zod -> cek izin -> transaksi -> audit
    queries.ts           # query baca (sudah memfilter field sensitif sesuai peran)
    schema.ts            # skema Zod
  components/{ui,admin,public,portal}/
  lib/                   # db, auth, rbac, money, phone, wa, ongkir, storage, push, token, audit, stock
  config/site.ts         # data statis yang jarang berubah (fallback); data utama ada di tabel Setting
prisma/ (schema.prisma, seed.ts)
docs/SPEC.md
.github/workflows/ (daily.yml, backup.yml)
tests/ (unit/, e2e/)
```

## Aturan coding
1. **Uang = `Int` rupiah**, tanpa float. Format tampilan hanya lewat `lib/money.ts` (`Rp1.250.000`).
2. **Nomor HP** dinormalisasi ke `62xxxxxxxxxx` (`lib/phone.ts`). **Plat** disimpan huruf besar tanpa spasi.
3. **Link WhatsApp** hanya dibuat lewat `lib/wa.ts`. Template pesan diambil dari Setting dan bisa diedit owner.
4. **Stok hanya berubah lewat `lib/stock.ts`** (`adjustStock`, `reserve`, `release`), yang juga menulis `StockMovement` dalam satu transaksi.
   Stok tidak boleh minus.
5. **Setiap mutasi** wajib melewati: validasi Zod → `requirePermission()` → transaksi DB → `audit()`.
6. **Data sensitif per peran difilter di server**, bukan cuma disembunyikan di UI.
   ADMIN dan MEKANIK tidak boleh melihat harga modal, HPP, laba, gaji, atau laporan keuangan (lihat matriks di SPEC).
7. **Token publik** (portal pelanggan): minimal 32 karakter acak dari `lib/token.ts`, tidak bisa ditebak, dan punya masa berlaku jika relevan.
   Jangan pernah membuka data berdasarkan plat atau nomor HP saja.
8. **Endpoint publik** (booking, checkout, upload bukti, ulasan): honeypot + rate limit per IP + validasi tipe dan ukuran file.
9. **Endpoint `/api/cron/*`** hanya bisa dipanggil dengan header `CRON_SECRET`. Semua job harus idempoten.
10. **API key ongkir hanya di server.** Cache hasil cek ongkir 24 jam per (tujuan + berat). Kalau API gagal, tampilkan fallback "Tanya ongkir via WA".
11. **Pembelian stok bukan pengeluaran** (agar laba tidak terhitung ganda). Simpan snapshot harga modal di setiap item nota/pesanan.
12. **UI**: Bahasa Indonesia, ikuti design system di SPEC. Setiap halaman punya state loading, empty, dan error.
13. **Kerjakan sesuai fase di SPEC.** Jangan menambah fitur atau dependency di luar spesifikasi tanpa diminta.
14. **Sebelum menyatakan selesai:** `pnpm lint && pnpm typecheck && pnpm test && pnpm build` harus lolos.
    Untuk alur kritis, tambahkan atau perbarui test e2e.

## Perintah
```
pnpm dev | pnpm build | pnpm lint | pnpm typecheck
pnpm test            # Vitest
pnpm test:e2e        # Playwright
pnpm db:migrate      # prisma migrate dev
pnpm db:deploy       # prisma migrate deploy (Railway pre-deploy)
pnpm db:seed
pnpm push:keys       # generate VAPID keys
```

## Environment variables
Lihat `.env.example`. Setiap variabel baru wajib ditambahkan di sana. Jangan pernah commit `.env`.
