# Deploy ke Railway (Free plan)

Batas Free plan ada di `CLAUDE.md`: maksimal 3 service, RAM 0,5 GB per service, satu custom domain hanya untuk service tipe Website, dan tidak ada cron.

Susunan service:

| Service | Isi |
|---|---|
| `web` | Aplikasi Next.js, tipe **Website** (supaya nanti bisa memakai custom domain) |
| `postgres` | Database PostgreSQL |
| `bucket` | Foto dan backup (S3 API) |

## 1. Siapkan project

1. Buat project baru di Railway, lalu tambahkan **PostgreSQL** dan **Bucket**.
2. Tambahkan service `web` dari repo GitHub, atau dari laptop dengan `railway up`. Railway membaca `railway.json`:
   - build: `pnpm build`;
   - pre-deploy: `pnpm db:deploy` (`prisma migrate deploy`);
   - start: `pnpm start`, dengan port diambil dari variabel `PORT`;
   - health check: `/masuk`.
3. Di service `postgres`, aktifkan **Public Network** (TCP proxy). Ini hanya dipakai backup dan seed dari laptop; aplikasi tetap memakai jaringan privat.
4. Di service `web`, buat domain bawaan Railway (`*.up.railway.app`).

## 2. Variabel service `web`

| Variabel | Nilai |
|---|---|
| `DATABASE_URL` | `${{Postgres.DATABASE_URL}}` |
| `BETTER_AUTH_SECRET` | acak, minimal 32 karakter (perintah ada di `.env.example`) |
| `BETTER_AUTH_URL` | `https://<domain>.up.railway.app` |
| `NEXT_PUBLIC_SITE_URL` | sama dengan `BETTER_AUTH_URL` |
| `WA_DRY_RUN` | `true` selama prototipe |
| `CRON_SECRET` | acak (dipakai mulai fase dengan cron) |
| `S3_ENDPOINT`, `S3_REGION`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` | dari tab Credentials bucket |

`NEXT_PUBLIC_SITE_URL` dibaca saat build. Kalau domain berubah, deploy ulang.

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
- Login sebagai OWNER, ADMIN, dan MEKANIK berhasil. ADMIN dan MEKANIK melihat "Tidak punya akses" di `/admin/audit`.
- Setelah deploy, lakukan hard refresh (`Ctrl+Shift+R`) kalau tampilan masih versi lama.
