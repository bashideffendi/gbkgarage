# Pindah dari data contoh ke data asli (go-live)

Checklist ini untuk Pemilik (atau yang membantu) saat GBK Garage siap memakai aplikasi sungguhan.
Selama prototipe, semua angka bisnis berasal dari data contoh (SPEC 12.1). Urutan langkahnya penting,
karena `pnpm db:clear-sample` menghapus data contoh secara permanen.

## 1. Sebelum mulai

- [ ] Backup terakhir berhasil (lihat `docs/RESTORE.md`). Kalau ragu, jalankan workflow **backup** di GitHub Actions secara manual.
- [ ] Semua anggota tim sudah punya akun dengan peran yang benar (OWNER / ADMIN / MEKANIK). Buat di **Pengaturan → Pengguna**; kata sandi sementara tampil sekali dan wajib diganti saat pertama masuk.
- [ ] Kata sandi akun Pemilik hasil seed sudah diganti (menu akun → **Ganti kata sandi**).
- [ ] Tidak ada WO yang sedang berjalan di papan bengkel (semua contoh sudah ditutup atau dibatalkan).

## 2. Isi data bisnis yang asli

Penanda contoh di banner dashboard hilang satu per satu begitu nilainya disimpan dari **Pengaturan** (`/admin/pengaturan`).
Kelompok yang tidak punya form (jasa & harga, logo & warna, isi website) ditandai manual di **Pengaturan → Lainnya → Tandai sudah asli** setelah isinya diganti.

| Kelompok | Yang diisi | Penanda yang hilang |
|---|---|---|
| Profil bengkel (tab Profil) | Nama, alamat, link Google Maps, **nomor WhatsApp bengkel** | `waNumber` |
| Jam buka & slot (tab Jam buka) | Jam per hari, istirahat, durasi slot, kapasitas mobil per slot | `schedule` |
| Rekening & QRIS (tab Pembayaran) | Nama bank, nomor rekening, atas nama, gambar QRIS statis (dan rekening penampungnya) | `bank` |
| Jasa & harga | Daftar jasa/paket dan harganya di **Katalog → Jasa** | `catalog` |
| Logo & warna | Logo dan warna utama (di kode, `config/site.ts` dan token desain) lalu tandai manual | `brand` |
| Isi website | Teks beranda, layanan, FAQ, foto (di kode) lalu tandai manual | `content` |

Catatan:
- Selama penanda `bank` masih ada, halaman bayar pelanggan menulis **"CONTOH, jangan transfer"** dan tombol salin rekening dimatikan.
- Akun kas di aplikasi (untuk laporan) perlu dicocokkan dengan rekening asli. Akun **Kas Tunai** tetap dipakai, sedangkan **Bank Contoh** dihapus oleh langkah 4.

## 3. Masukkan stok awal

1. Siapkan file CSV, misalnya ekspor dari Excel ("Simpan sebagai CSV"). Kolom wajib: `sku, nama, kategori, harga, stok`. Kolom opsional: `modal, minimum, barcode, satuan`.
   Contoh: `tests/fixtures/stok-awal.csv`.
2. Buka **Katalog → Produk & stok → Impor CSV** (khusus Pemilik).
3. Periksa pratinjau. Kalau ada baris yang salah, tidak ada yang disimpan: perbaiki file lalu pilih ulang.
4. Tekan **Terapkan impor**. Setiap perubahan stok tercatat sebagai penyesuaian di riwayat stok.

> Impor dilakukan **setelah** langkah 4 kalau SKU asli sama dengan SKU contoh. Kalau tidak, urutannya bebas.

## 3b. Toko online: ongkir dan supplier

- [ ] Ongkir otomatis: isi `ONGKIR_PROVIDER=rajaongkir`, `ONGKIR_API_KEY`, `ONGKIR_ORIGIN_ID` (id kecamatan Kartasura di RajaOngkir) dan `ONGKIR_COURIERS` di variabel Railway. Tanpa itu, checkout tetap jalan dan pelanggan diarahkan ke "Tanya ongkir via WA"; ongkir diisi dari **Pesanan**.
- [ ] Coba satu pesanan "Kirim ke alamat": cek ongkir harus menampilkan tarif. Kalau kosong, periksa log server `[ongkir]`.
- [ ] Ganti supplier contoh dengan supplier asli di **Supplier** (supplier contoh tanpa pembelian ikut terhapus di langkah 4).
- [ ] Mulai mencatat restock di **Pembelian** supaya harga modal rata-rata akurat. Opname pertama disarankan setelah impor stok awal.

## 4. Hapus data contoh

Jalankan dari komputer yang terhubung ke database produksi (`DATABASE_URL` mengarah ke Railway):

```bash
pnpm db:clear-sample -- --yes
```

Yang dihapus: semua baris berawalan `smp_` (pelanggan, kendaraan, booking, produk & stok contoh, jasa contoh, akun tim contoh),
beserta transaksinya (WO, nota, pembayaran, kas, poin, pesanan). Foto WO contoh dilepas dan dibersihkan otomatis oleh cron harian.
Akun Pemilik, Pengaturan, dan akun **Kas Tunai** tidak disentuh.

## 5. Nyalakan WhatsApp sungguhan

- [ ] Di Railway, ubah variabel `WA_DRY_RUN` menjadi `false`, lalu redeploy.
- [ ] Coba kirim satu pesan ke nomor sendiri dari halaman booking atau WO.

## 6. Buka untuk umum

- [ ] Banner "data contoh" di dashboard sudah hilang (semua penanda terisi).
- [ ] Halaman publik tidak lagi `noindex` (otomatis begitu banner hilang). Cek dengan "Lihat sumber halaman" di beranda.
- [ ] Buat satu booking percobaan dari HP, konfirmasi, lalu batalkan.
- [ ] Buat satu penjualan kasir percobaan bernilai kecil, lalu batalkan (void) dari akun Pemilik dengan "Kembalikan part ke stok".
- [ ] Pasang domain (lihat `docs/DEPLOY.md`) dan isi `NEXT_PUBLIC_SITE_URL` dengan domain itu.
