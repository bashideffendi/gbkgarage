# Catatan keputusan

Keputusan teknis yang menyimpang dari SPEC, atau yang tidak tertulis di SPEC. Yang terbaru ditulis di atas.

## Fase 0 (13 Des 2026)

| # | Keputusan | Alasan |
|---|---|---|
| D1 | **Next.js 16**: pemeriksaan login cepat ada di `src/proxy.ts` (pengganti `middleware`). Proxy hanya mengecek keberadaan cookie sesi. | Proxy tidak boleh jadi satu-satunya pengaman. Sesi, peran, dan status aktif selalu dicek di server: layout admin, `requirePermission()`, dan query yang memanggil `assertCan()`. |
| D2 | **Prisma 7** dengan driver adapter `@prisma/adapter-pg`, client di-generate ke `src/generated/prisma` (tidak di-commit), URL database di `prisma.config.ts`. Pool kecil (`max: 5`) dengan timeout koneksi 20 detik. | Pola resmi Prisma 7. Timeout panjang diperlukan karena database Railway bisa sedang tidur. |
| D3 | **Cookie cache sesi Better Auth dimatikan.** | Perubahan peran atau penonaktifan akun langsung berlaku di request berikutnya. Biayanya satu query sesi per request, masih ringan. |
| D4 | **Rate limit login 10 kali/menit per IP** (aturan global 60/menit), disimpan di tabel `auth_rate_limit`. | Aman dari tebak kata sandi dan tetap cukup untuk e2e. Kalau e2e bertambah, login sekali per peran lalu pakai `storageState`. |
| D5 | **Akun nonaktif ditolak saat membuat sesi** (`databaseHooks.session.create.before`). Setiap login dicatat ke audit log (`auth.login`). | Aturan SPEC: setiap aktivitas penting tercatat. |
| D6 | **`Notification` satu baris per penerima** (`userId` wajib), bukan `userId?/role?`. Notifikasi untuk satu peran di-fan-out saat dibuat. | Status baca per orang jadi sederhana dan query bel notifikasi tetap murah. |
| D7 | **Tanggal**: `Intl.DateTimeFormat` dengan `timeZone: Asia/Jakarta`, ditambah offset tetap UTC+7 untuk batas hari. `@date-fns/tz` tidak dipasang. | Indonesia tidak memakai DST, jadi offset tetap sudah benar. Dependency tetap sedikit. |
| D8 | **Warna primary di tema gelap `#3D8FC4` dengan teks gelap `#0B1620`.** | `#0B5C8A` di atas latar gelap kontrasnya kurang. Kombinasi ini lolos AA untuk teks tombol. |
| D9 | **Upload foto: WebP, dengan JPEG sebagai cadangan.** Maks 200 KB. Content-Type dan Content-Length ikut ditandatangani di presigned URL. | Sebagian browser lama belum bisa encode WebP. Tanda tangan mencegah browser mengganti tipe atau ukuran file. |
| D10 | **Tanpa `output: "standalone"`**: Railway menjalankan `next start`. | Lebih sederhana dan cocok dengan `pnpm start` untuk e2e. Penggunaan RAM dipantau setelah deploy. |
| D18 | **Setelan service Railway diatur di platform, tanpa `railway.json` dan tanpa IaC.** Daftar setelannya ada di `DEPLOY.md`. | Service baru tidak lagi membaca Config as Code (deprecated, berhenti total 1 Jan 2027). IaC `.railway/railway.ts` butuh paket npm `railway`; belum perlu untuk satu service. Bisa dipindah ke IaC nanti kalau service bertambah. |
| D19 | **Region Singapura** untuk `web`, `Postgres`, dan bucket. | Latensi dari Jawa Tengah jauh lebih rendah daripada region US. |
| D11 | **Akun hasil seed memakai `mustChangePassword=false`.** | Alur wajib ganti kata sandi belum dibuat di F0. OWNER produksi harus mengganti kata sandi seed secara manual sampai alur itu ada (fase Pengaturan). |
| D12 | **`/admin/audit` versi minimal sudah ada di F0** (100 baris terakhir, khusus OWNER). Viewer lengkap tetap di F7. | Dipakai untuk membuktikan penolakan akses di server lewat e2e (kriteria selesai F0). |
| D13 | **E2E lokal memakai Microsoft Edge** (`channel: "msedge"`). Di CI memakai Chromium dari Playwright. Server e2e = `pnpm build && pnpm start`; DB test dikosongkan dan di-seed ulang setiap run, dengan pengaman nama DB berakhiran `_test`. | Tidak perlu mengunduh browser, dan `pnpm dev` dilarang di laptop ini. |
| D14 | **Postgres lokal portable 18.4** di `C:\Claude-Projects\_tools\pgsql`, data di `..\pgdata`, dijalankan lewat `pnpm db:local start\|stop\|status`. | Tanpa admin dan tanpa Docker. |
| D15 | **Format backup**: SQL plain + gzip + `openssl enc -aes-256-cbc -pbkdf2 -iter 200000`. Retensi 14 harian + 8 mingguan (Minggu) dalam satu prefix `backups/`. | Bisa di-restore hanya dengan `openssl` + `psql`, tanpa alat khusus. Diuji lokal 13 Des 2026 (lihat `RESTORE.md`). |
| D16 | **Versi tooling**: ESLint 9 (plugin `eslint-config-next` belum mendukung 10), TypeScript 6.0 (`typescript-eslint` belum mendukung TS 7). | Kompatibilitas peer dependency. |
| D17 | **Halaman publik ISR (`revalidate` 5 menit). DB tidak dibaca saat build hanya kalau `DATABASE_URL` memakai host privat Railway (`*.railway.internal`).** Kalau Setting gagal dibaca, halaman dianggap masih mode prototipe (`noindex` + bar uji coba). | Build Railway tidak bisa menjangkau jaringan privat, jadi halaman build memakai fallback dan diperbarui di runtime paling lambat 5 menit setelah ada kunjungan. Build lokal dan e2e tetap membaca DB. Gagal ke arah aman. Setelah Setting atau katalog diubah dari admin, panggil `revalidatePath("/")`. |
| D20 | **`ServiceItem.priceIsFrom`** ditambahkan di luar daftar field SPEC 5. | SPEC 7.1 meminta teks "harga mulai" kalau harga tergantung kondisi; butuh penanda per jasa. |
| D21 | **Beranda menampilkan ilustrasi halaman lacak servis dan alur 4 langkah (booking, inspeksi berfoto, persetujuan estimasi, lacak & bayar)** sebelum fiturnya jadi. | Ilustrasi diberi keterangan "Contoh tampilan". Semua fitur itu masuk F1–F3, dan go-live baru dilakukan setelah F3, jadi isi beranda sudah benar saat situs dibuka untuk umum. Kalau go-live dimajukan, bagian ini wajib disesuaikan. |
