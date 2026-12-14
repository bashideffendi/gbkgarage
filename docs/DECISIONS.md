# Catatan keputusan

Keputusan teknis yang menyimpang dari SPEC, atau yang tidak tertulis di SPEC. Yang terbaru ditulis di atas.

## F5 selesai: keuangan & analitik (14 Des 2026)

| # | Keputusan | Alasan |
|---|---|---|
| D76 | **Pengeluaran punya tabel sendiri (`Expense` + `ExpenseCategory`)** dan selalu disertai kas keluar `EXPENSE` di transaksi yang sama. Pengeluaran tidak dihapus: dibatalkan dengan alasan, lalu uangnya dikembalikan lewat entri `ADJUSTMENT` masuk pada tanggal pengeluaran aslinya. | Jejak audit tetap ada, dan arus kas di periode itu tetap bersih. |
| D77 | **Periode laporan memakai tanggal WIB dengan batas akhir eksklusif.** Pilihannya: hari ini, 7 hari, bulan ini (bawaan), bulan lalu, 3 bulan, 12 bulan, tahun ini, atau rentang sendiri (maks. 2 tahun). Pembandingnya periode sebelumnya yang sama panjang. Untuk bulan berjalan, pembandingnya bulan lalu sampai tanggal yang sama. | Membandingkan bulan berjalan dengan satu bulan penuh akan selalu terlihat "turun". |
| D78 | **Pendapatan = Σ baris nota (qty × harga − diskon baris) − diskon nota − nilai tukar poin**, dari nota `PAID`/`PARTIAL` menurut `issuedAt`. Nota `PARTIAL` dihitung penuh. Gaji = kas `PAYROLL` keluar dikurangi yang masuk. | SPEC 6.11 (akrual per tanggal terbit). Diskon dan poin mengurangi omzet, bukan beban. |
| D79 | **Transfer antar akun = dua entri `TRANSFER` dengan `refId` yang sama. "Sesuaikan saldo" mencatat selisihnya sebagai `ADJUSTMENT`**, misalnya untuk saldo awal atau selisih hitung kas. Harus selalu ada minimal satu akun tunai yang aktif. | Saldo selalu bisa dirunut dari `CashEntry` (SPEC 6.11). |
| D80 | **Riwayat contoh 12 bulan** dibuat di seed (`prisma/seed/sample/history.ts`, seeded, idempoten, ID `smp_h_*`). Isinya kira-kira 500 WO selesai beserta booking (termasuk yang tidak datang), estimasi, nota, pembayaran, pengeluaran bulanan, gaji contoh, setoran kas, dan saldo awal. Riwayat ini **tidak membuat mutasi stok** karena dianggap terjadi sebelum stok awal. Dua part sengaja tidak pernah terjual supaya contoh "stok lambat" terisi. | Laporan dan analitik perlu data untuk prototipe dan screenshot. Mengubah stok akan merusak angka stok contoh F4. |
| D81 | **Analitik operasional terbuka untuk OWNER dan ADMIN (`analytics.read`); tab Keuangan dan semua angka rupiah memakai `finance.read` dan dicek di server.** Rata-rata rating baru tampil setelah fitur ulasan (F6). | Matriks SPEC 3 dan 7.9. |
| D82 | **Stok lambat** = part aktif dengan stok > 0 yang tidak keluar (`SALE`/`WORKORDER`) dan tidak muncul di nota lunas selama 90 hari. Nilainya = stok × harga modal rata-rata saat ini. | SPEC 7.9. Nota ikut dihitung karena riwayat contoh tidak membuat mutasi stok. |
| D83 | **Ekspor CSV memakai `GET /api/export/{laba-rugi,arus-kas,piutang,pengeluaran}`** dengan parameter periode yang sama. Format: pemisah titik koma, BOM UTF-8, angka rupiah polos. Sel yang diawali `=+-@` diberi tanda kutip tunggal supaya tidak dibaca sebagai formula. Tanpa login → 401, selain OWNER → 403. | Mudah dibuka di Excel versi Indonesia, dan aman dari formula injection. |
| D84 | **Grafik memakai Recharts**: ComposedChart untuk omzet/laba dan bar bertumpuk untuk booking vs walk-in. Daftar teratas cukup batang HTML. Warna diambil dari token `--chart-*`, jadi otomatis ikut dark mode. Grafik di Ringkasan keuangan selalu menampilkan minimal 6 bulan. | Stack CLAUDE.md. Tren tidak terbaca kalau datanya cuma satu batang. |
| D85 | **"Hari Ini" versi OWNER** menambah omzet, laba kotor, dan kas masuk hari ini, serta laba bersih bulan berjalan. Shortcut `g u` membuka Keuangan, `g a` membuka Analitik. | SPEC 14 F5. |

## F4 selesai: toko & inventaris (14 Des 2026)

| # | Keputusan | Alasan |
|---|---|---|
| D64 | **Penyedia ongkir lewat `ONGKIR_PROVIDER`**: `rajaongkir` (Komerce, butuh `ONGKIR_API_KEY` + `ONGKIR_ORIGIN_ID`) atau `mock` (tarif tiruan stabil, dipakai e2e). Kosong = cek ongkir mati dan checkout langsung menawarkan "Tanya ongkir via WA". Integrasi RajaOngkir belum diuji ke API sungguhan (jaringan sandbox tidak mengizinkan). | [T5] belum dijawab; kode penyedia terisolasi di `lib/ongkir.ts`. |
| D65 | **Tarif yang dipilih pelanggan dicek ulang di server** (`getOngkirQuote` + `pickOption`, dari cache 24 jam). Kalau tidak cocok, pesanan ditolak dengan "Tekan Cek ongkir lagi". Pelanggan boleh melewati cek ongkir; admin mengisi ongkir sebelum pelanggan membayar. | Harga dari browser tidak pernah dipercaya. |
| D66 | **Setiap pesanan punya satu nota `ORDER` yang langsung terbit (UNPAID)** begitu total diketahui: saat checkout (ambil di bengkel / ongkir dari cek ongkir) atau saat admin mengisi ongkir. Ongkir menjadi baris nota jenis baru `SHIPPING`, tidak mendapat poin. Mengubah ongkir mem-void nota lama (selama belum ada pembayaran) dan menerbitkan nota baru. | Bukti bayar, verifikasi, kas, dan poin memakai alur nota F3 tanpa duplikasi (SPEC 5: snapshot harga modal ada di nota pesanan). |
| D67 | **Pesanan toko dibayar penuh sekali** lewat bukti bayar di `/o/`. Saat bukti dikirim: status `PAYMENT_REVIEW` dan reservasi tidak kedaluwarsa. Ditolak: kembali `AWAITING_PAYMENT`, batas bayar baru 24 jam, reservasi diperbarui (dipesan ulang kalau sempat kedaluwarsa), alasan tampil di `/o/`. Lunas: reservasi dikomit jadi `SALE`, status `PROCESSING`. | SPEC 6.7. Bayar sebagian membuat status pesanan ambigu. |
| D68 | **Pembatalan pesanan**: sebelum lunas oleh ADMIN/OWNER (reservasi dilepas, nota di-void). Sesudah lunas hanya OWNER (nota di-void: uang dicatat REFUND, barang kembali ke stok). Pesanan yang sudah dikirim tidak bisa dibatalkan dari halaman pesanan. | Sama dengan izin void nota (OWNER). |
| D69 | **Cron harian juga mem-void nota pesanan kedaluwarsa** yang belum dibayar dan mengisi `closedAt`, serta menghapus `OngkirCache` kedaluwarsa. | Nota kedaluwarsa tidak boleh terhitung piutang; link `/o/` berlaku 30 hari setelah ditutup. |
| D70 | **Resi dinormalisasi** (huruf besar, tanpa spasi) lalu dicek panjangnya (5–40). Resi bisa diubah selama status `Dikirim`. | Resi sering disalin dengan spasi. |
| D71 | **Pembelian stok bisa dicatat "belum dibayar"** (utang ke supplier) lalu ditandai lunas dari detail pembelian; kas keluar `PURCHASE` dicatat saat dibayar. Baris produk sama digabung dengan harga rata-rata tertimbang. | Bengkel sering mengambil barang dulu. Pembelian tetap bukan pengeluaran (aturan 11). |
| D72 | **Opname memotret stok semua part aktif saat dimulai; yang diterapkan saat disetujui adalah selisih (hitung − potret)**, sehingga penjualan selama penghitungan tetap terhitung. Part yang tidak dihitung tidak berubah. Hanya satu opname aktif. Nomor `SO2612-0001`. | SPEC 6.5. Prefiks "SO" supaya tidak tertukar dengan angka 0 di font mono. |
| D73 | **Blind count**: selama opname dihitung, ADMIN tidak melihat stok sistem; OWNER melihat selisih saat menyetujui dan bisa mengembalikan untuk dihitung ulang. | Hitungan tidak ikut-ikutan angka sistem. |
| D74 | **Izin baru**: `order.manage` (OWNER, ADMIN), `stock.read` dan `stock.opname` (OWNER, ADMIN), `opname.approve` dan `purchase.manage` (OWNER). Harga modal per mutasi (`unitCost`) dibuang di server untuk selain OWNER. | Matriks SPEC 3, [T11]. |
| D75 | **Supplier contoh** (`smp_sup_*`, 5 buah) ikut seed; pembelian contoh tidak di-seed. `db:clear-sample` menghapus pembelian (+kas) dari supplier/produk contoh, item opname produk contoh, dan seluruh cache ongkir. | Pembelian contoh akan mengubah harga modal produk contoh. |

## F3 selesai: nota & kasir (14 Des 2026)

| # | Keputusan | Alasan |
|---|---|---|
| D53 | **Nota ada di modul `invoice`**, bukan `order` seperti tabel modul SPEC. `Invoice` tidak punya `orderId`; pesanan toko menunjuk nota lewat `Order.invoiceId`. | Nota servis, kasir, dan pesanan toko berbagi logika bayar/poin/kas; modul `order` (F4) tinggal memanggil `invoice/store`. |
| D54 | **Draf nota langsung mendapat nomor (`N2612-0001`)** saat dibuat, tidak menunggu terbit. Draf yang dibuang di-void, nomornya tidak dipakai ulang. | Nomor bisa disebut ke pelanggan sejak awal; nomor berurutan tanpa celah tidak diwajibkan SPEC. |
| D55 | **Nota WO hanya bisa terbit saat WO `Siap diambil`** (atau sudah `Selesai`). Draf boleh dibuat sejak `Cek akhir`. | Stok WO dikomit saat READY (D46); selisih part nota vs WO dihitung saat terbit (part tambahan keluar, part batal kembali). |
| D56 | **Void nota WO mengembalikan part dengan ref WO**, bukan ref nota. | Nota pengganti menghitung ulang selisih dari mutasi WO, sehingga part tidak keluar dua kali atau hilang. Diuji di `tests/integration/invoice-ledger.test.ts`. |
| D57 | **Aturan poin memakai nilai bawaan kode** (1 poin / Rp10.000, 1 poin = Rp100, tukar maks. 50% nota) sampai halaman Pengaturan loyalti ada. Poin didapat saat nota lunas, dibalik saat void. | [T8] belum dijawab; angka sama dengan SPEC 6.8. |
| D58 | **Diskon ADMIN dibatasi 10% dari harga kotor**; OWNER bebas. | Mencegah diskon besar tanpa sepengetahuan pemilik; angka [asumsi]. |
| D59 | **Foto bukti bayar memakai `ownerType: "workorder"`** dan hanya bisa dibuka staf dengan izin pembayaran (atau lewat token WO). Upload bukti publik: token WO + nota terbuka + rate limit 10/jam per IP, maksimal 3 bukti menunggu per nota. | Tidak ada endpoint yang membuka data hanya dengan nomor nota. |
| D60 | **Transfer dan QRIS masuk ke rekening BANK pertama** kecuali staf memilih akun lain; tunai ke akun CASH. | [T6]: QRIS statis masuk ke rekening penampung. |
| D61 | **Impor CSV stok bersifat semua-atau-tidak**: satu baris salah membatalkan seluruh impor. Stok disetel ke angka di file lewat `adjustStock` (ADJUSTMENT), dan transaksi impor diberi batas waktu 60 detik. | Data stok awal harus bersih; pratinjau menunjukkan semua kesalahan sekaligus. |
| D62 | **`db:clear-sample` mempertahankan akun "Kas Tunai" (`smp_acc_kas`)** dan menghapus transaksi (WO, nota, kas, poin) milik pelanggan/produk contoh. | Kasir butuh akun tunai; akun bank contoh harus diganti rekening asli. |
| D63 | **Halaman Pengaturan (rekening, QRIS, jam, WA) dikerjakan di F7.** Sampai itu, nilai Setting diisi lewat seed, dan `docs/GO-LIVE.md` menunjuk ke halaman tersebut. | Tidak tercantum eksplisit di fase mana pun; dikelompokkan dengan penyempurnaan. |

## F2 selesai: bengkel inti (14 Des 2026)

| # | Keputusan | Alasan |
|---|---|---|
| D42 | **Driver storage lokal (`STORAGE_DRIVER=local`)** untuk pengembangan dan e2e: URL upload/unduh ditandatangani HMAC ke `/api/media-local`, file di `LOCAL_STORAGE_DIR`. Produksi tetap bucket S3. | E2E foto bisa jalan tanpa bucket. Disk Railway tidak permanen, jadi driver ini tidak boleh dipakai di Railway. |
| D43 | **Foto disimpan dua versi: FULL (sisi panjang 1600 px) dan THUMB (400 px), masing-masing ≤ 200 KB, berbagi id dasar.** Item inspeksi menyimpan id FULL. | Daftar dan portal hanya memuat thumbnail sehingga hemat kuota dan kredit. |
| D44 | **MEKANIK hanya melihat WO yang ditugaskan kepadanya** (papan, detail, polling, scan). Admin bisa menugaskan ulang kapan saja. | Matriks peran SPEC; menghindari mekanik mengubah WO orang lain. |
| D45 | **Status `Selesai` (DONE) belum bisa dipilih di F2.** WO ditutup lewat nota lunas atau "Diambil, belum lunas" di F3. | SPEC 6.3: DONE butuh nota. |
| D46 | **Ambil part hanya mencatat event di timeline.** Stok fisik berkurang saat WO `Siap diambil` (komit reservasi), sesuai SPEC 6.5. | Menghindari stok terpotong dua kali. |
| D47 | **Part disetujui yang stoknya kurang tetap berstatus disetujui, WO pindah ke `Menunggu part`.** Saat dipindah kembali ke `Dikerjakan`, sistem memesan sisa part; kalau stok masih kurang, perpindahan ditolak. | Persetujuan pelanggan tidak hilang hanya karena stok; reservasi tetap tidak boleh minus. |
| D48 | **Isi QR kartu WO = `GBK:<kode WO>`**, bukan URL. Ukuran kartu 85 × 55 mm. | Kartu yang tertinggal di mobil tidak membuka data apa pun tanpa login. |
| D49 | **Harga modal produk boleh diisi OWNER di formulir produk** (sementara sampai pembelian F4 menghitung harga modal rata-rata). Penyesuaian stok manual khusus OWNER, lewat `adjustStock`. | Stok awal dan modal perlu bisa diisi sebelum impor CSV (F3) dan pembelian (F4). |
| D50 | **Komponen paket jasa (`PackageComponent`) belum dibuat.** Paket diperlakukan seperti jasa biasa dengan satu harga. | Belum dibutuhkan alur F2; ditunda sampai ada kebutuhan nyata. |
| D51 | **Tabel admin F2 memakai tabel biasa dengan pencarian server**, belum TanStack Table (sorting, filter kolom, simpan kolom). | Dipasang bersamaan di F7 (penyempurnaan) supaya konsisten di semua tabel. |
| D52 | **E2E memakai ulang sesi per peran dalam satu worker.** | Login lewat form dibatasi 10 kali per menit; seluruh suite melebihi batas itu. |

## F1 selesai: push, cron, halaman publik (14 Des 2026)

| # | Keputusan | Alasan |
|---|---|---|
| D36 | **Service worker ditulis tangan (`public/sw.js`), tanpa Serwist.** Isinya hanya `push` dan `notificationclick`, tanpa precache. Manifest dari `src/app/manifest.ts` (`start_url: /admin`). | Next 16 membangun dengan Turbopack; plugin Serwist butuh webpack/esbuild tambahan. Dashboard wajib login dan datanya harus segar, jadi precache halaman tidak berguna dan berisiko menampilkan data basi. Satu dependency lebih sedikit. |
| D37 | **"Push diterima" (kriteria F1) diuji di `tests/integration/push-delivery.test.ts`** dengan `web-push` di-mock: notifikasi ke peran yang benar, isi tanpa data sensitif, dan langganan 410 dihapus. E2E menguji API langganan dan pusat notifikasi. | Browser headless tidak bisa menerima push dari FCM/APNs di CI. Bagian yang kita tulis (siapa penerima, payload, pembersihan) tetap teruji dengan DB sungguhan. |
| D38 | **Teks `/privasi` dan `/ketentuan` disimpan di kode** (`modules/content/legal.ts`), belum di `ContentBlock`. Masa garansi jasa (7 hari / 1.000 km) dan aturan retur (3 hari) adalah **asumsi** yang wajib dikonfirmasi pemilik (T12). | Editor konten (`/admin/konten`) belum ada; teks hukum jarang berubah. Dipindah ke ContentBlock saat editor konten dibuat. |
| D39 | **Daftar H-1** tampil sebagai kartu "Besok perlu diingatkan" di Hari Ini (jumlah booking besok yang belum dikirimi WA `booking_reminder`, menuju tampilan booking besok). Cron harian tidak menulis antrean terpisah. | Data dihitung langsung dari `Booking` + `WaLog`, jadi selalu akurat walau cron telat. Ringkasan pagi (push) tetap dikirim cron, sekali per tanggal lewat `CronRun`. |
| D40 | **Tugas harian F1 baru mencakup**: pesanan kedaluwarsa → `EXPIRED` + lepas reservasi, hapus `RateLimit` kedaluwarsa dan `Media` tak terkonfirmasi > 24 jam, ringkasan pagi. Pengingat servis, tindak lanjut, dan `OngkirCache` ditambahkan saat modulnya dibuat (F4, F6). | Sesuai fase SPEC 14. |
| D41 | **Langganan push dibatasi 10 perangkat per user**; yang paling lama tidak diperbarui dihapus. | Mencegah tabel membengkak dari browser yang berganti-ganti. |

## F1 booking (14 Des 2026)

| # | Keputusan | Alasan |
|---|---|---|
| D29 | **Template WA tambahan `booking_rescheduled` dan `booking_cancelled`** di luar tabel SPEC 8.2. Teks awal ada di `modules/notify/templates.ts`; Setting `wa.templates` hanya menyimpan template yang diubah OWNER. | Admin perlu mengabari jadwal ulang dan pembatalan dari bengkel. Editor template menyusul di Pengaturan. |
| D30 | **Generasi "Belum tahu"** (`LAINNYA`) boleh dipilih di formulir booking. | Banyak pemilik tidak hafal generasinya; tim melengkapinya saat check-in. |
| D31 | **Data pelanggan/kendaraan yang sudah ada tidak ditimpa dari booking publik** (dicocokkan lewat nomor HP dan plat). Plat milik pelanggan lain tetap dipakai sebagai kendaraan booking. | Formulir publik tidak boleh mengubah data CRM; tim merapikan di admin. Tidak ada data yang dibuka ke publik dari pencocokan ini. |
| D32 | **Uji konkurensi slot** di `tests/integration/` (Vitest + Postgres sungguhan lewat `DATABASE_URL_TEST`, dilewati kalau tidak ada). Terbukti gagal tanpa `pg_advisory_xact_lock`. | Kriteria F1. Unit test tanpa DB tidak bisa membuktikan kunci transaksi. |
| D33 | **Panel "Menunggu konfirmasi" hanya untuk tanggal di luar tampilan**; booking di tanggal yang dilihat cukup tampil di slotnya. Tombol Konfirmasi per baris memakai varian outline. | Menghindari kartu ganda dan lebih dari satu tombol aksen per layar (11.8). |
| D34 | **`PW_CHROMIUM_PATH`** (opsional) di `playwright.config.ts` untuk memakai Chromium yang sudah terpasang. | Sandbox cloud punya Chromium dengan versi berbeda dari `@playwright/test`. |
| D35 | **`UserFacingError` dipindah ke `lib/errors.ts`** (masih diekspor ulang dari `lib/action.ts`). | Supaya logika DB (`lib/stock`, `modules/booking/store`) bisa diuji tanpa memuat auth/sesi. |

## Toko dimajukan dari Fase 4 (13 Des 2026)

| # | Keputusan | Alasan |
|---|---|---|
| D22 | **Sebagian F4 dikerjakan lebih dulu untuk prototipe**: katalog `/toko` (filter generasi dan kategori), detail `/toko/p/[slug]`, keranjang `localStorage`, checkout, dan `/o/[token]`. Yang **belum** dibuat: unggah bukti bayar, halaman admin pesanan (isi ongkir, verifikasi, kirim), cek ongkir API (T5), cron kedaluwarsa, supplier, pembelian, opname. | Diminta pemilik untuk demo prototipe. Model data mengikuti SPEC 5 sehingga sisa F4 tinggal menambah layar dan aksi. |
| D23 | **Foto produk contoh**: 12 foto Wikimedia Commons berlisensi bebas (domain publik, CC BY, CC BY-SA), dipotong persegi dan dikompres ke WebP di `public/images/products/`, ditautkan lewat `Product.imageUrl`. Kredit (penulis, lisensi, sumber, keterangan perubahan) tampil di detail produk dan `/toko/kredit-foto`. | Foto dari hasil Google Images umumnya berhak cipta. Foto asli bengkel nanti lewat `mediaIds` (bucket), lalu `imageUrl` dan kredit contoh dihapus bersama data contoh. |
| D24 | **`Order.invoiceId` opsional, `Order.itemsTotal` dan `Order.closedAt` ditambahkan.** Nota pesanan dibuat di F3 saat modul nota ada. | Total barang perlu tampil di `/o/` sebelum ada nota; `closedAt` untuk aturan link berlaku 30 hari setelah pesanan ditutup. |
| D25 | **Pesanan kirim dibuat dengan `shippingCost = null`** ("Menunggu ongkir"); ambil di bengkel langsung `0`. Batas bayar 24 jam dihitung sejak pesanan dibuat. | Fallback SPEC 6.7 selama API ongkir belum dipilih. Saat admin mengisi ongkir (F4), batas bayar di-reset 24 jam. |
| D26 | **Filter toko memakai query string** (`/toko?kategori=rem&generasi=SIRION-15`), bukan rute `/toko/[kategori]`. | Satu halaman ISR untuk semua filter; daftar produk tetap ada di HTML awal. Rute per kategori bisa ditambah nanti untuk SEO. |
| D27 | **Checkout publik**: honeypot, waktu isi minimal 3 detik, rate limit 10 pesanan per IP per jam di tabel `rate_limit`. Harga dan berat selalu diambil dari DB, stok direservasi 24 jam lewat `lib/stock.ts`, dan staf OWNER/ADMIN mendapat baris `Notification`. | CLAUDE.md aturan 4 dan 8. Batas 10 (bukan 5 seperti booking) karena satu pelanggan wajar memesan ulang setelah salah isi. |
| D28 | **Beranda dirombak**: foto Sirion dari pemilik, pemilih generasi yang mengarah ke toko, bagian cara kerja berlatar gelap, dan etalase 4 part. Wordmark "GBK" tetap sementara sampai file logo diterima (T3). | Masukan pemilik: tampilan sebelumnya terlalu polos. Diferensiasi dari bengkel umum: spesialis Sirion, kecocokan part per generasi, dan transparansi servis. |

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
