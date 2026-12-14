# Sistem GBK Garage

Aplikasi untuk **GBK Garage Sirioners**, bengkel spesialis Daihatsu Sirion di Kartasura, Sukoharjo. Isinya satu aplikasi Next.js:

- **website publik dan toko sparepart**: `/`, `/layanan`, `/booking`, `/toko`, `/ulasan`;
- **portal pelanggan lewat link bertoken**: `/b` booking, `/s` lacak servis dan bayar, `/o` pesanan, `/k` kartu pelanggan, `/r` ulasan;
- **dashboard tim** di `/admin` untuk peran Pemilik (OWNER), Admin, dan Mekanik.

Bisnisnya sederhana: tanpa payment gateway, tanpa WhatsApp API berbayar, tanpa layanan berbayar. Biayanya hanya domain.
Spesifikasi lengkap ada di [`docs/SPEC.md`](docs/SPEC.md), keputusan teknis di [`docs/DECISIONS.md`](docs/DECISIONS.md), dan aturan kerja di [`CLAUDE.md`](CLAUDE.md).

## Menjalankan di komputer sendiri

Yang dibutuhkan: Node.js 22+, pnpm 10+, dan PostgreSQL 16+ (versi 18 sama dengan Railway).

```bash
pnpm install
cp .env.example .env            # isi DATABASE_URL, BETTER_AUTH_SECRET, dan SEED_* (lihat komentar di file)
pnpm db:migrate                 # buat tabel di database lokal
pnpm db:seed -- --sample        # akun OWNER/ADMIN/MEKANIK + data contoh (pelanggan, WO, stok, keuangan 12 bulan)
pnpm dev                        # buka http://localhost:3000, dashboard di /admin
```

Catatan:
- Tidak punya Postgres terpasang? Di Windows bisa memakai Postgres portable: isi `PG_BIN` dan `PGDATA_DIR` di `.env`, lalu `pnpm db:local start`.
- Tanpa bucket S3, isi `STORAGE_DRIVER=local` supaya foto disimpan di `.data/media` (khusus pengembangan).
- Notifikasi push butuh kunci VAPID: `pnpm push:keys`, lalu salin hasilnya ke `.env`.
- Ongkir otomatis opsional (`ONGKIR_*`). Tanpa itu, checkout menampilkan "Tanya ongkir via WA".
- `WA_DRY_RUN=true` membuat tombol WhatsApp hanya menampilkan pratinjau pesan, tanpa membuka `wa.me`.

### Perintah

| Perintah | Fungsi |
|---|---|
| `pnpm dev` | Server pengembangan |
| `pnpm build` / `pnpm start` | Build dan jalankan versi produksi |
| `pnpm lint` / `pnpm typecheck` | ESLint dan TypeScript |
| `pnpm test` | Unit dan integration test (Vitest) |
| `pnpm test:e2e` | Test alur kritis (Playwright). Memakai `DATABASE_URL_TEST`, yang **dikosongkan setiap run** |
| `pnpm db:migrate` | Buat migrasi baru dari `prisma/schema.prisma` (pengembangan) |
| `pnpm db:deploy` | Terapkan migrasi (dipakai Railway saat pre-deploy) |
| `pnpm db:seed` | Isi akun dan Setting awal (`--sample` untuk data contoh, `--owner-only` untuk produksi bersih) |
| `pnpm db:clear-sample -- --yes` | Hapus semua data contoh (`smp_*`) saat pindah ke data asli |
| `pnpm push:keys` | Buat kunci VAPID untuk Web Push |

Sebelum menyatakan pekerjaan selesai, keempat perintah ini harus lolos: `pnpm lint && pnpm typecheck && pnpm test && pnpm build`.

### Akun dan peran

| Peran | Bisa |
|---|---|
| Pemilik (OWNER) | Semua, termasuk harga modal, laba, keuangan, gaji, rekening, pengguna, dan audit log |
| Admin | Booking, bengkel, nota, kasir, pesanan, stok, pelanggan, absensi, Pengaturan umum. Tanpa data keuangan sensitif |
| Mekanik | Mode mekanik di HP: WO yang ditugaskan, inspeksi berfoto, usulan pekerjaan, absen Masuk/Pulang |

Akun tim dibuat Pemilik di **Pengaturan → Pengguna**. Kata sandi sementara tampil sekali dan wajib diganti saat pertama masuk.
Shortcut dashboard: `Ctrl/⌘ K` untuk pencarian dan perintah, `?` untuk daftar shortcut, `/` untuk fokus ke kolom cari, `g` lalu huruf untuk pindah halaman.

## Deploy ke Railway

Ringkasnya (langkah lengkap ada di [`docs/DEPLOY.md`](docs/DEPLOY.md)):

1. Buat project Railway berisi tiga service: **`web`** (repo ini, tipe Website), **PostgreSQL**, dan **Bucket** untuk foto. Batasan Free plan ada di `CLAUDE.md`.
2. Setelan service `web`: build `pnpm build`, pre-deploy `pnpm db:deploy`, start `pnpm start`, health check `/masuk`, sleep saat sepi aktif.
3. Isi variabel service `web` sesuai `.env.example`: `DATABASE_URL`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `NEXT_PUBLIC_SITE_URL`, `CRON_SECRET`, `S3_*`, `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`, serta `ONGKIR_*` (opsional).
4. Isi data awal sekali dari laptop ke URL publik database: `pnpm db:seed -- --owner-only`, atau `--sample` untuk prototipe.
5. Isi GitHub Secrets untuk tugas terjadwal (Free plan tidak punya cron):
   - `daily.yml` memanggil `/api/cron/daily` setiap pagi. Butuh `APP_URL` dan `CRON_SECRET`.
   - `backup.yml` membuat backup terenkripsi ke bucket. Butuh `DATABASE_PUBLIC_URL`, `BACKUP_PASSPHRASE`, dan `S3_*`.
6. Push ke branch `main`, dan Railway deploy otomatis. Setelah itu cek daftar di bagian "Cek setelah deploy" pada `docs/DEPLOY.md`.

Saat siap memakai data asli, ikuti checklist [`docs/GO-LIVE.md`](docs/GO-LIVE.md): isi Pengaturan, impor stok awal, hapus data contoh, lalu set `WA_DRY_RUN=false`.

## Restore backup

Backup dibuat setiap hari pukul 02.00 WIB dan tersimpan terenkripsi di bucket (`backups/YYYY-MM-DD.sql.gz.enc`, 14 hari terakhir ditambah backup hari Minggu selama 8 minggu). Langkah lengkapnya ada di [`docs/RESTORE.md`](docs/RESTORE.md):

1. Unduh file backup dari folder `backups/` di bucket.
2. Dekripsi dengan `BACKUP_PASSPHRASE` (`openssl enc -d ...`), lalu restore ke **database lokal** dulu untuk memeriksa isinya.
3. Restore ke produksi hanya dalam keadaan darurat. Urutannya: backup kondisi sekarang, hentikan service `web`, kosongkan schema, restore, lalu nyalakan lagi `web`. Pre-deploy `pnpm db:deploy` akan menjalankan migrasi yang tertinggal.

Uji restore minimal sekali sebulan, dan catat hasilnya di bagian "Riwayat uji restore" pada `docs/RESTORE.md`.

## Struktur singkat

```
src/app/(public)     website & toko         src/modules/<domain>   logika bisnis per domain
src/app/(portal)     link pelanggan         src/lib                uang, HP, plat, WA, stok, auth, storage
src/app/admin        dashboard tim          prisma/                skema, migrasi, seed
src/app/api          upload, cron, push     tests/                 unit, integration, e2e
```
