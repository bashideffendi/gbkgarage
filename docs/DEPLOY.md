# Deploy ke Railway

Batasan yang dipakai ada di `CLAUDE.md` (Free plan: maksimal 3 service, RAM 0,5 GB per service, satu custom domain hanya untuk service tipe Website, tanpa cron). Workspace saat ini memakai plan Hobby, tapi aplikasi tetap dijaga dalam batas itu.

## Kondisi saat ini (13 Des 2026)

| | |
|---|---|
| Project | `gbk-garage` (environment `production`) |
| URL | https://gbkgarage08.masbash.id (custom domain sejak 15 Des 2026; domain bawaan https://web-production-d6326a23.up.railway.app masih aktif) |
| Repo | `bashideffendi/gbkgarage`, branch `main` (push = deploy otomatis) |
| Region | `web` dan `Postgres` di Asia Tenggara (Singapura), bucket `gbk-media` di `sin` |
| Postgres | versi 18, TCP proxy publik aktif (untuk seed dan backup) |

Susunan service:

| Service | Isi |
|---|---|
| `web` | Aplikasi Next.js, tipe **Website** (supaya nanti bisa memakai custom domain) |
| `postgres` | Database PostgreSQL |
| `bucket` | Foto dan backup (S3 API) |

## 1. Siapkan project

1. Buat project baru di Railway, lalu tambahkan **PostgreSQL** dan **Bucket**.
2. Tambahkan service `web` dari repo GitHub (branch `main`). Setelan service diatur di Railway, **bukan** lewat `railway.json`: service baru tidak lagi membaca Config as Code, dan IaC (`.railway/railway.ts`) butuh paket npm tambahan. Setelan yang dipakai:
   - build: `pnpm build`;
   - pre-deploy: `pnpm db:deploy` (`prisma migrate deploy`);
   - start: `pnpm start`, dengan port dari variabel `PORT` (3000);
   - health check: `/masuk`, timeout 120 detik;
   - restart: `ON_FAILURE`, maksimal 3 kali;
   - sleep saat sepi (serverless): aktif;
   - region: `asia-southeast1-eqsg3a` (Singapura).

   Setelan ini bisa diubah di dashboard (Settings service `web`) atau lewat `railway api` dengan mutation `serviceInstanceUpdate`.
3. Di service `Postgres`, buat TCP proxy publik (`railway tcp-proxy create --port 5432 --service Postgres`) dan variabel `DATABASE_PUBLIC_URL` = `postgresql://${{PGUSER}}:${{POSTGRES_PASSWORD}}@${{RAILWAY_TCP_PROXY_DOMAIN}}:${{RAILWAY_TCP_PROXY_PORT}}/${{PGDATABASE}}`. Ini hanya dipakai backup dan seed dari laptop; aplikasi tetap memakai jaringan privat.
4. Di service `web`, buat domain bawaan Railway (`*.up.railway.app`).

## 2. Variabel service `web`

| Variabel | Nilai |
|---|---|
| `DATABASE_URL` | `${{Postgres.DATABASE_URL}}` |
| `DATABASE_PUBLIC_URL` | `${{Postgres.DATABASE_PUBLIC_URL}}`. Hanya dipakai saat build, supaya beranda dan toko hasil build sudah berisi part dan ulasan (D122). Tanpa variabel ini, bagian itu kosong setiap kali service bangun dari tidur sampai halaman diperbarui. |
| `BETTER_AUTH_SECRET` | acak, minimal 32 karakter (perintah ada di `.env.example`) |
| `BETTER_AUTH_URL` | `https://<domain>.up.railway.app` |
| `NEXT_PUBLIC_SITE_URL` | sama dengan `BETTER_AUTH_URL` |
| `WA_DRY_RUN` | `true` selama prototipe |
| `CRON_SECRET` | acak (dipakai mulai fase dengan cron) |
| `S3_ENDPOINT`, `S3_REGION`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` | dari tab Credentials bucket |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | dari `pnpm push:keys` (notifikasi push ke tim) |
| `ONGKIR_PROVIDER`, `ONGKIR_API_KEY`, `ONGKIR_ORIGIN_ID`, `ONGKIR_COURIERS` | opsional, ongkir otomatis (lihat `docs/GO-LIVE.md`) |

`NEXT_PUBLIC_SITE_URL` dibaca saat build. Kalau domain berubah, deploy ulang. Setelah ganti domain, samakan juga `BETTER_AUTH_URL` (kalau tidak, login dari domain baru bisa ditolak) dan secret GitHub `APP_URL` untuk cron harian.

## 3. Isi data awal (sekali saja)

Seed dijalankan dari laptop ke URL publik database. Di produksi, seed **wajib** memakai flag:
- `--sample`: data contoh lengkap, untuk prototipe;
- `--owner-only`: akun OWNER dan Setting saja.

Jalankan dari Git Bash:

```bash
export DATABASE_URL="<URL publik Postgres>" NODE_ENV=production
export SEED_OWNER_EMAIL=... SEED_OWNER_PASSWORD=...        # kata sandi kuat, minimal 10 karakter
export SEED_ADMIN_EMAIL=... SEED_ADMIN_PASSWORD=...        # hanya untuk --sample
export SEED_MEKANIK_EMAIL=... SEED_MEKANIK_PASSWORD=...    # hanya untuk --sample
pnpm db:seed -- --sample
```

Seed aman dijalankan ulang: akun dan Setting yang sudah ada tidak ditimpa.

## 4. Backup harian (GitHub Actions)

Isi GitHub Secrets di repo (Settings → Secrets and variables → Actions):

| Secret | Nilai |
|---|---|
| `DATABASE_PUBLIC_URL` | URL publik Postgres |
| `BACKUP_PASSPHRASE` | acak dan panjang; simpan juga di pengelola kata sandi pemilik |
| `S3_ENDPOINT`, `S3_REGION`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` | sama dengan bucket |

Samakan `PG_MAJOR` di `.github/workflows/backup.yml` dengan versi mayor Postgres di Railway. Versinya bisa dicek dengan `select version();`.

Setelah secret terisi, jalankan workflow `backup` secara manual satu kali, lalu uji restore ke DB lokal mengikuti `docs/RESTORE.md`.

## 5. Cek setelah deploy

- `https://<domain>/` menampilkan bar "Situs masih uji coba" dan memuat `noindex`.
- `/admin` tanpa login diarahkan ke `/masuk`.
- Akun demo prototipe `admin` / `admin` (D117) bisa masuk. Nonaktifkan dari Pengaturan → Pengguna sebelum data asli masuk.
- Login sebagai OWNER, ADMIN, dan MEKANIK berhasil. Ganti kata sandi hasil seed lewat menu akun → **Ganti kata sandi**. ADMIN dan MEKANIK melihat "Tidak punya akses" di `/admin/audit`.
- Setelah deploy, lakukan hard refresh (`Ctrl+Shift+R`) kalau tampilan masih versi lama.
