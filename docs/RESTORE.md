# Restore backup database

Backup dibuat otomatis setiap hari pukul 02.00 WIB oleh `.github/workflows/backup.yml`.

- Isi file: `pg_dump` format SQL, dikompres gzip, lalu dienkripsi AES-256 (`openssl enc -aes-256-cbc -pbkdf2 -iter 200000`).
- Lokasi: bucket Railway, `backups/YYYY-MM-DD.sql.gz.enc`.
- Retensi: 14 hari terakhir, ditambah backup hari Minggu selama 8 minggu.
- Passphrase: GitHub Secret `BACKUP_PASSPHRASE`. Pemilik juga wajib menyimpan salinannya di pengelola kata sandi. Tanpa passphrase, backup tidak bisa dibuka.

Jalankan semua perintah di bawah dari **Git Bash**, bukan PowerShell. PowerShell bisa merusak data biner saat di-pipe.

## 1. Ambil file backup

Pilih salah satu cara:

- **Dashboard Railway:** buka service bucket, masuk ke folder `backups/`, lalu unduh file tanggal yang dibutuhkan.
- **AWS CLI:** isi kredensial dari tab Credentials bucket, lalu jalankan:

```bash
export AWS_ACCESS_KEY_ID=... AWS_SECRET_ACCESS_KEY=... AWS_DEFAULT_REGION=auto
aws s3 cp "s3://<bucket>/backups/2026-12-14.sql.gz.enc" . --endpoint-url "<S3_ENDPOINT>"
```

## 2. Restore ke database lokal (uji atau investigasi)

```bash
PG=/c/Claude-Projects/_tools/pgsql/bin
export PGHOST=localhost PGUSER=postgres PGPASSWORD=postgres
read -rs -p "Passphrase backup: " BACKUP_PASSPHRASE; echo; export BACKUP_PASSPHRASE

"$PG/dropdb" -w --if-exists gbk_restore
"$PG/createdb" -w gbk_restore
openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 -pass env:BACKUP_PASSPHRASE -in 2026-12-14.sql.gz.enc \
  | gunzip \
  | "$PG/psql" -w -q -v ON_ERROR_STOP=1 -d gbk_restore > /dev/null
```

Cek hasilnya dengan membandingkan jumlah baris tabel utama:

```bash
"$PG/psql" -w -d gbk_restore -tA -c "select (select count(*) from \"user\") as users, (select count(*) from customer) as customers, (select count(*) from vehicle) as vehicles, (select count(*) from _prisma_migrations) as migrations"
```

Kalau passphrase salah, `openssl` gagal dengan `bad decrypt` dan tidak ada data yang masuk.

## 3. Restore ke produksi (darurat)

Langkah ini menimpa seluruh data produksi. Lakukan hanya kalau data produksi rusak atau hilang.

1. **Backup kondisi sekarang dulu.** Jalankan workflow `backup` secara manual (tab Actions → backup → Run workflow), supaya masih bisa kembali kalau restore keliru.
2. **Hentikan sementara service `web`** di Railway (Settings → Pause, atau hapus deployment aktif), supaya tidak ada data baru yang masuk selama restore.
3. **Kosongkan schema** memakai URL publik database (tab Connect → Public Network):

   ```bash
   psql "$DATABASE_PUBLIC_URL" -v ON_ERROR_STOP=1 -c "DROP SCHEMA public CASCADE; CREATE SCHEMA public;"
   ```

4. **Restore:**

   ```bash
   openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 -pass env:BACKUP_PASSPHRASE -in <file>.sql.gz.enc \
     | gunzip | psql "$DATABASE_PUBLIC_URL" -q -v ON_ERROR_STOP=1 > /dev/null
   ```

5. **Nyalakan lagi service `web`.** Pre-deploy `pnpm db:deploy` tidak mengubah apa pun kalau backup sudah memuat semua migrasi. Kalau backup lebih lama dari migrasi terakhir, migrasi yang tertinggal akan dijalankan.
6. **Cek:** masuk sebagai OWNER, buka Hari Ini dan Audit log, lalu cocokkan jumlah pelanggan dengan hasil langkah 2.

`psql` versi server Railway bisa dipasang dari paket PostgreSQL. Di laptop ini, pakai `C:\Claude-Projects\_tools\pgsql\bin\psql.exe` (versi 18 bisa membaca dump dari server versi lebih lama).

## Riwayat uji restore

| Tanggal | Sumber | Hasil |
|---|---|---|
| 13 Des 2026 | `gbk_dev` lokal (data contoh), pipeline yang sama dengan workflow | Lolos: jumlah baris `user`, `account`, `customer`, `vehicle`, `setting`, `_prisma_migrations` sama persis. Passphrase salah ditolak. |
| _belum_ | Backup pertama dari produksi Railway | Wajib diuji setelah deploy (kriteria selesai F0) |
