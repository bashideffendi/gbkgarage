<!-- Hasil Claude Research dari pemilik (15 Des 2026), disalin apa adanya. Bahan usulan fitur dashboard;
     belum menjadi spesifikasi. Fitur baru hanya dibangun setelah dipilih pemilik (CLAUDE.md aturan 13). -->

# Riset Produk: Software Manajemen Bengkel Mobil Kecil Spesialis Satu Merek di Indonesia

Yang paling cepat menaikkan pendapatan bengkel 3–6 orang adalah inspeksi digital berfoto yang dikirim lewat link WhatsApp dengan persetujuan per item, lalu pekerjaan yang ditolak ditindaklanjuti otomatis. Kedua hal ini sudah hampir Anda miliki, jadi sebaiknya Anda menyempurnakannya lebih dulu sebelum menambah modul baru. Data AS konsisten mengaitkan inspeksi berfoto dengan rata-rata nota 27–28% lebih tinggi. Di Indonesia, keluhan terbesar pelanggan justru "biaya tambahan tanpa konfirmasi", jadi foto ditambah persetujuan tertulis di WA menjawab masalah lokal yang paling nyata.

## Ringkasan Rekomendasi

**TL;DR**
- **Jadikan inspeksi digital → link estimasi di WA → setuju/tolak per item sebagai alur inti.** Wajibkan minimal ~5 foto; menurut blog vendor Torque360, 5 foto per inspeksi adalah "the minimum baseline for measurable ARO impact". Untuk inspeksi lengkap, targetkan 8–20 foto. Tampilkan item merah lebih dulu dan simpan jejak persetujuan. Laporan Detect Auto "The State of Inspection Intelligence, Volume 1, 2026" (50.000 inspeksi) menyimpulkan bahwa data AutoVitals, Tekmetric, dan Detect Auto "converge on a 27 to 28 percent lift in average repair order tied to strong digital inspection practice". Di Indonesia, persetujuan tertulis lewat chat adalah pelindung utama dari sengketa "getok harga".
- **Pendapatan terbesar berikutnya ada di data yang sudah Anda simpan.** Ini mencakup tindak lanjut otomatis pekerjaan yang ditolak (item kuning/merah) dan pengingat servis berbasis km/waktu dengan estimasi odometer. Keduanya murah dibangun dan langsung memakai modul CRM serta WhatsApp yang sudah ada.
- **Untuk bengkel kecil, cukup 6 KPI:** jumlah mobil, rata-rata nilai nota, rasio persetujuan estimasi, laba kotor jasa vs part, comeback, dan retensi 12 bulan. Tampilkan di HP pemilik. Efisiensi/produktivitas mekanik berbasis jam baru relevan bila bengkel mencatat waktu standar per pekerjaan. Kebanyakan bengkel Indonesia memakai harga jasa paket dan komisi mekanik, bukan tarif per jam.

**Rekomendasi yang bisa langsung dikerjakan (urut prioritas):**
1. **Perketat modul inspeksi digital (DVI) yang sudah ada.** Buat template checklist per model dari merek spesialis Anda, dengan 20–40 poin dikelompokkan per sistem. Pakai status Hijau/Kuning/Merah yang wajib disertai ukuran (mm kampas, kedalaman alur ban, tegangan aki) dan perkiraan waktu ("ganti dalam ±3 bulan/5.000 km"). Tetapkan minimal foto per item kuning/merah, tambahkan anotasi panah/lingkaran dan video pendek, lalu buat laporan otomatis yang mengurutkan Merah → Kuning → Hijau.
2. **Jadikan link estimasi sebagai bukti persetujuan.** Sediakan tombol setuju/tolak per baris dan stempel waktu. Saat ada temuan baru di tengah pengerjaan, kirim ulang link berisi "estimasi revisi". Simpan foto part lama sebelum dan sesudah. Tambahkan opsi "setujui via telepon" yang wajib dicatat oleh kasir (nama, jam, nominal). Ini menyesuaikan kebiasaan pelanggan Indonesia yang sering menyetujui lisan.
3. **Bangun "Pekerjaan Tertunda" (declined/deferred work).** Setiap item yang ditolak otomatis menjadi daftar tindak lanjut dengan jadwal WA, misalnya H+7, H+30, dan saat servis berikutnya. Item itu juga muncul lagi di check-in kunjungan berikutnya.
4. **Upgrade pengingat servis menjadi prediktif.** Hitung rata-rata km/hari dari riwayat odometer, lalu kirim pengingat sebelum 10.000 km atau 6 bulan, mana yang lebih dulu. Lampirkan paket servis yang relevan untuk model tersebut dan tombol booking slot.
5. **Siapkan paket/canned jobs per model.** Isi dengan jasa dan part standar, termasuk opsi part asli (genuine) vs aftermarket sebagai versi lokal dari "good/better/best". Keunggulan bengkel satu merek adalah daftar ini bisa sangat akurat.
6. **Buat dashboard KPI 1 layar di HP pemilik** berisi 6 KPI inti, dengan perbandingan minggu ini vs minggu lalu.
7. **Kirim permintaan ulasan Google otomatis** via WA setelah nota lunas, hanya ke pelanggan yang tidak sedang komplain.
8. **Rapikan mode mekanik di HP.** Gunakan bottom navigation, tombol besar di zona jempol, kamera sebagai aksi utama, scan QR di gantungan kunci/kartu work order, dan antrean unggah foto offline.
9. **Patuhi UU PDP dan biaya WhatsApp API.** Minta persetujuan (opt-in) terpisah untuk pesan promosi, bedakan template "utility" (pengingat servis, status) dari "marketing", dan siapkan prosedur bila terjadi kebocoran data.
10. **Jangan prioritaskan payment gateway.** QRIS statis sudah memadai untuk sebagian besar nota bengkel kecil. Yang lebih berguna adalah fitur mencocokkan pembayaran transfer/QRIS ke nota.

---

## Detail Topik 1 — Software Manajemen Bengkel Terkemuka: yang Disukai, Dikeluhkan, dan Alur Kerjanya

### Alur kerja harian yang didukung pemain utama
Pemain utama di AS (Tekmetric, Shopmonkey, AutoLeap, Shop-Ware) mendukung alur yang pada dasarnya sama: **booking → check-in (scan VIN/plat) → inspeksi digital oleh mekanik di HP/tablet → estimasi dengan foto dikirim via SMS/email → pelanggan setuju/tolak per item → pengerjaan dan pemesanan part → QC → nota dan pembayaran → follow-up (pengingat, ulasan, pekerjaan tertunda)**. Alur software Anda sudah mencakup hampir seluruhnya. Perbedaan utamanya ada di integrasi katalog part, pembayaran terintegrasi (termasuk bayar cicil), dan pemasaran otomatis.

### Tekmetric (AS)
- **Rating:** 4,9/5 dari 458 ulasan di G2 dan 4,7 dari 103 ulasan di Capterra.
- **Paling disukai:** Mudah dipakai dan cepat dikuasai karyawan baru. Satu ulasan Capterra menyebut karyawan baru bisa "fluent within a week". Pelanggan juga bisa menyetujui atau menolak pekerjaan via teks/email sambil melihat foto inspeksi. Seorang pemilik menulis bahwa kliennya "appreciate being able to review, approve or decline jobs via text/email and see pictures of inspections and worn parts". Integrasi katalog part juga dipuji.
- **Keluhan:**
  - Harga. Satu ulasan menyebut biaya bisa melewati USD 1.000/bulan dengan add-on, dan ada ulasan "too expensive".
  - Kurva belajar dan "too many clicks for simple tasks".
  - Dukungan pelanggan (ulasan negatif soal CS).
  - Aplikasi mobile yang "leaves quite a bit to be desired", meskipun versi web mobile menutupinya.
  - Integrasi PartsTech yang sering bermasalah.
  - Permintaan fitur: video di inspeksi dan jadwal per mekanik.
- **Catatan relevansi:** Banyak ulasan Tekmetric di Capterra berasal dari pengguna yang pindah dari Mitchell 1 Manager SE ("So much better than Mitchell"). Ini menunjukkan sistem lama berbasis desktop kalah dari sistem cloud dengan foto dan persetujuan digital.

### Shopmonkey (AS)
- **Rating:** 4,6/5 dari 411 ulasan di G2 per November 2026, dengan 77% bintang 5 dan 18% bintang 4. Harga awal USD 179/bulan untuk 3 lisensi pengguna (G2).
- **Paling disukai:** Inspeksi digital dan SMS berfoto yang mempercepat persetujuan. Pemindai VIN dan plat nomor juga membuat check-in sangat cepat. Satu ulasan Capterra menulis: "Texting photos of worn tires directly to customers... speeds up job approvals. The built-in VIN and license plate scanner also make check-ins incredibly fast."
- **Keluhan:**
  - Lag atau lambat ("constant lag... when inputting data", G2).
  - Desain ulang "Shopmonkey 2.0" yang menambah jumlah klik.
  - Mahal untuk bengkel 1–2 orang.
  - Versi HP tidak menampilkan semua fitur ("on phone it can't show its full features").
  - Keluhan dukungan dan penagihan setelah pembatalan.

### AutoLeap (AS)
- **Rating:** 4,8/5 dari 705 ulasan di G2 dengan harga awal USD 179/bulan, dan sekitar 4,9 dari 740-an ulasan di Capterra.
- **Paling disukai:** Onboarding dan dukungan. Ringkasan Capterra mencatat 97% positif dari 69 ulasan bertema onboarding. Fitur lain yang dipuji adalah persetujuan estimasi via teks ("Customers approve estimates instantly via phone"), SMS pemasaran dan pengingat, serta integrasi ulasan Google.
- **Keluhan:**
  - Harga (40% negatif dari 53 ulasan bertema biaya).
  - Bug setelah pembaruan bulanan.
  - Estimasi "live" yang bisa berubah saat pelanggan sedang melihat.
  - Tidak ada alat efisiensi teknisi ("does not have any technician efficiency tools").
  - Kontrak payment processor 3 tahun yang tidak diungkap jelas.
- **Pelajaran untuk Anda:** Kunci versi estimasi yang sudah dikirim. Perubahan harus menjadi revisi baru yang perlu disetujui ulang.

### Shop-Ware (AS)
- **Rating:** 4,9/5 dari 41 ulasan di G2, dengan 162 ulasan di Capterra.
- **Paling disukai:** Navigasi paling mudah ("Shop-Ware is the easiest system to navigate"), transparansi untuk pelanggan, dan dirancang oleh pemilik bengkel.
- **Keluhan:**
  - Mahal untuk bengkel baru. Menurut Capterra (2026), Shop-Ware "starts at $279 per month for the flat-rate Startup plan with unlimited users", dengan paket Pro USD 379, Master USD 499, dan Ultimate+ USD 999 per bulan. Sumber pihak ketiga lain (SoftwareAdvice, Software Finder) masih mencantumkan USD 249.
  - Tidak bisa memakai payment processor sendiri.
  - Harga tidak dipublikasikan dan implementasi cukup berat.
  - Satu ulasan G2 menilai DVI-nya "doesn't have the best digital vehicle inspections".

### Garage Hive (UK), Mitchell 1, AutoVitals, dan lainnya
- **Garage Hive** diposisikan untuk bengkel UK dan Irlandia. Data ulasan pengguna yang kredibel untuk Garage Hive terbatas dalam riset ini. Situs perbandingan yang ditemukan berkualitas rendah dan tidak dijadikan dasar.
- **AutoVitals** bukan sistem manajemen bengkel penuh. Ia adalah lapisan DVI dan workflow di atas sistem POS (NAPA TRACS, Tekmetric, Manager SE). Ini menunjukkan DVI cukup bernilai untuk dijual sebagai produk tersendiri.
- Data ulasan untuk Garage360 atau padanannya tidak ditemukan dalam riset ini.

### Pemain Indonesia
Pasar lokal didominasi aplikasi **kasir/POS bengkel**, belum platform alur kerja penuh:
- **Bengkel Pintar – POS Bengkel:** nota estimasi, work order, print thermal Bluetooth, laporan, komisi mekanik, multi cabang. Rating 4,8★ dari 29 ulasan dan 5K+ unduhan di Play Store. Changelog-nya memuat perbaikan cetak nota/PDF, laporan keuangan duplikat, dan login. Deskripsinya bahkan masih menyebut "pengusaha laundry", tanda kualitas listing yang rendah.
- **Warsya:** paket gratis (POS, mekanik, pelanggan, laporan 2 bulan) dan paket Rp50.000/bulan dibayar tahunan. Rating 4,8★ dari 83 ulasan dan 5K+ unduhan. Changelog-nya memperbaiki cetak struk 80 mm dan data pembelian yang hilang.
- **Tuneup:** menonjolkan "POS Kasir Kilat & QRIS Dinamis", komisi mekanik, dan multi cabang.
- **BengkelPos:** order dan antrean, kasir, stok, komisi montir, dan "reminder servis via WhatsApp".
- **Turboly POS Bengkel:** manajemen kendaraan, pengingat servis, garansi dan klaim, loyalitas dan voucher, serta akuntansi.
- **Omegasoft:** komisi teknisi otomatis dan multi cabang.

**Kesimpulan kompetitif:** Fitur pemain lokal berkisar pada kasir, stok, komisi, laporan, dan pengingat WA. Inspeksi digital berfoto, persetujuan estimasi via link, dan papan Kanban jarang ditonjolkan. Di sinilah diferensiasi Anda. Data rating aplikasi lokal sangat tipis (puluhan ulasan), sehingga belum bisa menggambarkan keluhan pengguna Indonesia secara andal.

### Pola keluhan lintas produk dan implikasinya untuk Anda
| Keluhan berulang | Contoh | Implikasi desain |
|---|---|---|
| Harga tinggi / add-on | Tekmetric, Shopmonkey, AutoLeap, Shop-Ware | Harga flat yang jelas untuk 3–6 pengguna, tanpa biaya per modul |
| Terlalu banyak klik / kurva belajar | Tekmetric, Shopmonkey 2.0 | Aksi harian maksimal 2–3 ketukan; jangan ubah UI drastis tanpa masa transisi |
| Lambat / lag | Shopmonkey, AutoLeap | Prioritaskan kecepatan; cache lokal; unggah foto di latar belakang |
| Versi HP tidak lengkap | Shopmonkey, Tekmetric | Mode mekanik dan dashboard pemilik harus "mobile-first", bukan versi web yang dikecilkan |
| Bug setelah update / data laporan salah | AutoLeap, Shopmonkey | Uji regresi pada laporan keuangan; laporan yang salah merusak kepercayaan pemilik |
| Estimasi berubah saat dilihat | AutoLeap | Versi estimasi terkunci + revisi yang disetujui ulang |

**Fitur pesaing AS yang tidak relevan untuk Anda saat ini:** bayar cicil (BNPL) terintegrasi, text-to-pay kartu kredit, integrasi katalog part AS (PartsTech), dan matriks markup multi-lokasi. Di Tekmetric pun, transaksi BNPL masih kurang dari 1% pembayaran.

---

## Detail Topik 2 — KPI Bengkel: Definisi, Rumus, Patokan, dan Relevansi

**Catatan sumber:** Hampir semua patokan di bawah berasal dari **AS** dan sebagian besar dari vendor software atau konsultan, bukan studi independen. Patokan paling kuat yang ditemukan adalah **Tekmetric Auto Repair Industry Index (data bengkel pengguna Tekmetric, Januari–Juni 2023)**. Patokan khusus Indonesia untuk KPI bengkel **praktis tidak tersedia** secara publik.

| KPI | Definisi & rumus | Patokan (sumber, negara) | Relevansi bengkel 3–6 orang |
|---|---|---|---|
| Jumlah mobil (car count) | Jumlah nota/RO yang ditutup per periode | Tidak ada angka absolut yang bisa dipindahkan; Tekmetric mencatat kenaikan rata-rata 6,35% (H1 2023, AS) | **Tinggi.** Pantau mingguan; ukur kapasitas slot vs terisi |
| Rata-rata nilai nota (ARO) | Total penjualan ÷ jumlah nota | USD 585,91 rata-rata nasional; regional USD 533–698 (Tekmetric Index 2023, AS) | **Tinggi.** KPI dengan daya ungkit terbesar; bandingkan nota dengan vs tanpa inspeksi digital |
| Rasio persetujuan estimasi (close ratio) | Nota selesai ÷ estimasi terkirim, atau Rp disetujui ÷ Rp diusulkan | 80% estimasi menjadi RO selesai; regional 72,77–82,57% (Tekmetric Index 2023, AS) | **Tinggi.** Ukur dalam Rp, bukan hanya jumlah estimasi; pisahkan per kategori merah/kuning |
| Laba kotor jasa (labor GP) | (Pendapatan jasa − biaya upah/komisi mekanik) ÷ pendapatan jasa | 57,15–61,84% (Tekmetric Index 2023, AS); target 60–70% (Kaizen CPAs, AS) | **Tinggi.** Di Indonesia biaya jasa = gaji + komisi; hitung otomatis dari skema komisi |
| Laba kotor part (parts GP) | (Penjualan part − HPP part) ÷ penjualan part | 32,06–34,63%; bengkel dengan 3 matriks markup mencapai ~35% (Tekmetric Index 2023, AS) | **Tinggi.** Bengkel sering tidak tahu margin per part; tampilkan per kategori |
| Laba kotor total | (Penjualan − HPP part − biaya jasa langsung) ÷ penjualan | 53,67–57,78% (Tekmetric Index 2023, AS) | Tinggi, sebagai ringkasan |
| Tarif jasa efektif (ELR) | Pendapatan jasa ÷ jam terjual (billed hours) | 90–95% dari tarif resmi (SideKick360, AS); tarif rata-rata USD 125–143/jam (Tekmetric Index 2023, AS) | **Sedang.** Hanya bermakna bila jasa punya "jam standar" per pekerjaan |
| Efisiensi mekanik | Jam terjual (flag/billed) ÷ jam kerja aktual di pekerjaan | >100% berarti lebih cepat dari waktu standar (definisi umum, AS) | **Rendah–sedang.** Perlu waktu standar per pekerjaan dan clock-in/out per job |
| Produktivitas mekanik | Jam terjual ÷ jam tersedia (hadir) | 7–9 jam terjual per mekanik per hari 8 jam pada bengkel teratas (SideKick360, AS) | **Sedang.** Versi sederhana: "jam terisi Kanban ÷ jam hadir" |
| Jam terjual vs jam tersedia (utilisasi kapasitas) | Σ jam terjual ÷ Σ jam tersedia semua mekanik | Pengganti praktis produktivitas di tingkat bengkel | **Sedang–tinggi** bila slot booking memakai durasi per paket |
| Comeback (perbaikan ulang) | Nota comeback ÷ total nota (umumnya dalam 30 hari, keluhan sama) | 3–5% "standar industri" (mechanics.app, AS); arah <2% (mysyara); tidak ada patokan resmi yang disepakati | **Tinggi.** Murah dibuat: tandai "comeback" saat check-in, tautkan ke nota asal dan mekanik |
| Retensi pelanggan 12 bulan | Pelanggan periode lalu yang kembali dalam 12 bulan ÷ pelanggan periode lalu | 50–60% rata-rata, 70%+ kuat (SideKick360, AS); 58% rata-rata (Booking Automotive, AS); first-visit return ~40% (Pitlane, AS) | **Tinggi.** Bengkel spesialis satu merek seharusnya punya retensi lebih tinggi; ukur kohort per bulan |
| Jam per nota (hours per RO) | Jam terjual ÷ jumlah nota | Tidak ada patokan kuat yang ditemukan | Rendah untuk awal |
| Rasio part : jasa | Penjualan part ÷ penjualan jasa | 0,8–1,0 (Repair Shop Solutions, AS) | Rendah–sedang; berguna untuk melihat apakah jasa "terlalu murah" |

**KPI yang benar-benar relevan untuk bengkel kecil.** Mulailah dengan jumlah mobil, ARO, dan rasio persetujuan. Beberapa konsultan AS (Garage Auto, Kaizen CPAs) juga menyarankan memulai dari 3 KPI (ARO, jumlah mobil, ELR atau laba kotor). Setelah itu tambahkan laba kotor jasa vs part, comeback, dan retensi. Efisiensi dan produktivitas berbasis jam baru masuk akal jika aplikasi menyimpan "waktu standar" per paket. Ini realistis untuk bengkel satu merek karena pekerjaan berulang.

**Penyesuaian konteks Indonesia (data terbatas, sebagian besar anekdotal):**
- **Harga jasa** umumnya berupa paket tetap untuk pekerjaan rutin dan per jam untuk diagnosis atau pekerjaan kompleks. Blog vendor Turboly memberi contoh paket "Servis Ringan Rp150.000" dan "Jasa Turun Mesin Rp750.000". Seorang pengguna forum Seraya Motor menyebut tarif per jam "Rp 180rb–300rb per jam" untuk mobil merek pasaran, dengan waktu standar seperti ganti oli 0,5 jam dan ganti fuel pump 3 jam. Ini klaim forum, bukan data resmi. Kepala cabang Auto2000 (diler Toyota) menyebut layanan inspeksinya dikenakan "kurang lebih Rp 250 ribuan per jam" (detikOto, Desember 2024). **Tidak ditemukan tabel tarif jasa per jam resmi ATPM yang dipublikasikan.**
- **Upah mekanik** lazimnya gaji pokok ditambah komisi jasa. Panduan KasGo memberi contoh komisi 10% dari jasa (tune-up Rp150.000 → komisi Rp15.000) dan menyebut part umumnya tanpa komisi. Skema bagi hasil 40–75% jasa banyak dilaporkan, tetapi terutama di bengkel motor. Artinya, "laba kotor jasa" di Indonesia harus dihitung dari skema komisi plus gaji, bukan upah per jam.
- **Margin part:** tidak ada survei yang kuat. Artikel Neraca (tentang part motor) menyebut margin aftermarket "50% hingga 500%", sedangkan part genuine, oli, dan ban "7% hingga 25%". Untuk toko part mobil disebut 10–30%. Perlakukan ini sebagai indikasi kasar. Karena itu, fitur yang paling berguna adalah menampilkan margin aktual per part dari data HPP bengkel sendiri.

---

## Detail Topik 3 — Praktik Terbaik Inspeksi Digital (DVI)

### Struktur checklist
- **Kelompokkan per sistem/area kendaraan:** ruang mesin dan cairan, aki dan kelistrikan, lampu dan wiper, rem (per roda), ban (per roda: alur, tekanan, kode DOT), kaki-kaki dan suspensi, kolong (kebocoran, knalpot), interior dan AC. Format seperti ini dipakai di contoh checklist multi-titik, misalnya checklist 31 poin NextCarHub dengan rekomendasi "sekarang" dan "segera".
- **Jumlah poin:** rekomendasi umum 20–50 item (Supportlane). MyAutoShopPro sengaja memakai 25 item dan memperingatkan agar tidak membuat checklist 150 poin, karena "technicians resent them, customers skim them". Untuk bengkel satu merek, buat **template per model** sekitar 25–40 poin, plus item khas model tersebut (penyakit umum model). Ini keunggulan spesialis yang sulit ditiru bengkel umum.
- **Konsistensi lebih penting daripada kedalaman.** Blog praktik terbaik AutoVitals, berdasarkan data pelanggan 2023–2024, menganjurkan "Digitally Inspect 80%+ of Vehicles in Your Shop" agar efek ARO konsisten, serta "Take 30+ Good Pictures". Detect Auto melaporkan median inspeksi di platformnya 21 menit, lebih cepat dari patokan praktik terbaik 30 menit.

### Kategori warna
- **Hijau** = baik/OK, **Kuning** = perlu perhatian segera atau pantau, **Merah** = perlu tindakan sekarang (keselamatan atau kegagalan dekat). Ini konvensi yang dipakai AutoLeap, Supportlane, dan lainnya.
- **Kuning wajib disertai ukuran dan rentang waktu.** MyAutoShopPro mengingatkan: tanpa ukuran, pelanggan "learns yellow just means upsell". Dalam konteks Indonesia yang penuh kecurigaan "dikadalin", aturan ini krusial.
- **Urutan penyajian:** Merah dulu, lalu Kuning, lalu Hijau. Item hijau tetap ditampilkan karena membangun kepercayaan (blog Torque360). Klaim Torque360 bahwa tingkat persetujuan item kuning "30–50%" berasal dari blog vendor dan perlu diperlakukan sebagai indikasi saja.

### Foto, video, dan anotasi
- **Jumlah foto:**
  - Data AutoVitals 2023–2024: nota dengan **20+ foto rata-rata 30,4% lebih tinggi** dibanding nota dengan ≤5 foto.
  - AutoVitals juga melaporkan ARO **45% lebih tinggi** untuk inspeksi dengan 40+ foto, dan **19% lebih tinggi** bila foto diedit atau dianotasi.
  - Tekmetric menemukan bengkel yang mengirim **8–12 foto pada lebih dari 50% nota** mencapai ARO lebih tinggi.
  - Tekmetric Index 2023 menyarankan 1–5 foto untuk pekerjaan ringan dan 20+ foto untuk inspeksi atau perbaikan besar.
- **Video masih jarang dipakai.** Di Tekmetric, video atau file lain dikirim ke pelanggan di **kurang dari 1%** inspeksi, padahal rata-rata ada 5 foto per inspeksi. Tekmetric juga menyarankan video perkenalan mekanik untuk pelanggan baru. Ini peluang diferensiasi yang murah: video 10–20 detik dengan suara mekanik menjelaskan kebocoran atau suara bunyi.
- **Desain alat:** kamera langsung dari item checklist, anotasi panah/lingkaran/teks, foto "sebelum/sesudah", dan catatan suara yang otomatis menjadi teks (opsional).

### Pengaruh ke persetujuan estimasi dan ARO
| Temuan | Sumber (negara) | Catatan kualitas |
|---|---|---|
| ARO +27% atau lebih bila praktik terbaik DVI diikuti; pelanggan menyetujui pekerjaan 76% lebih banyak dibanding inspeksi kertas | AutoVitals (AS) | Klaim vendor |
| Nota dengan DVI rata-rata USD 741 vs USD 612 tanpa DVI | Tekmetric (AS) | Data platform vendor; korelasi, bukan kausal |
| Victory Auto Service (28 lokasi): +USD 128 per nota bila DVI dipakai; >USD 300 di lokasi terbaik | Studi kasus AutoVitals (AS) | Studi kasus vendor |
| Data AutoVitals, Tekmetric, dan Detect Auto "converge" pada kenaikan ARO 27–28% | Detect Auto, State of Inspection Intelligence 2026 (AS; 50.000 inspeksi) | Laporan vendor yang menggabungkan sumber lain |
| Persetujuan perbaikan >USD 1.000 naik dari 20–25% menjadi 55–65% | Blog BOLT ON Technology (AS) | Blog vendor tanpa metodologi |
| "Foto di inspeksi menaikkan ARO 87%" | Rilis Tekmetric Mobile App | Klaim pemasaran; jangan dijadikan patokan |

**Interpretasi:** Semua angka berasal dari vendor AS dan bersifat korelasional. Bengkel yang rajin memfoto kemungkinan juga lebih disiplin secara umum. Tetapi arahnya konsisten dari banyak sumber. Untuk perencanaan produk yang konservatif, gunakan **"+15–25% ARO bila >80% mobil diinspeksi dengan ≥5 foto"** sebagai hipotesis, lalu ukur sendiri lewat analitik nota dengan vs tanpa DVI. Laporan perbandingan ini sebaiknya menjadi fitur bawaan.

---

## Detail Topik 4 — Pola Tampilan Aplikasi Bengkel di HP

### Untuk mekanik
- **Navigasi:** bottom navigation dengan 3–4 tab: *Tugas Saya*, *Inspeksi*, *Scan*, *Profil*. Taruh aksi utama di zona jempol. Corvus Intelligence mencatat zona jangkauan jempol pada layar 5,5 inci hanya mencakup sekitar **60% bagian bawah** layar saat dipegang satu tangan. Pojok kiri atas, tempat tombol "kembali" default Android, adalah area yang paling sulit dijangkau.
- **Tombol besar untuk tangan kotor atau bersarung.** Panduan field-app (Koder.ai) menyarankan target sentuh minimal sekitar 44 px dengan jarak lega. Sarung tangan menurunkan presisi sentuh menjadi sekitar **20–25 mm** (Corvus Intelligence, konteks militer). Jadi tombol status seperti "Mulai", "Tunggu Part", "Selesai/QC" sebaiknya selebar layar. Pasangkan ikon dengan label teks, dan gunakan kontras tinggi untuk area bengkel yang terang atau gelap.
- **Offline-first dan antrean unggah foto.** Foto harus tersimpan instan di HP lalu diunggah di latar belakang dengan indikator status (antre/mengunggah/gagal). Studi kasus redesign aplikasi inspeksi lapangan (Simplileap, 220 teknisi) menambahkan "sync status chip" dan aksi di zona jempol. Hasilnya: waktu tugas turun **38%** dan tiket dukungan soal navigasi turun **52%** dalam 60 hari. Ini studi kasus agensi, bukan riset independen.
- **Scan QR/barcode:**
  - Cetak QR di gantungan kunci atau kartu work order saat check-in. Mekanik cukup scan untuk membuka pekerjaan.
  - Scan barcode part saat diambil dari stok untuk otomatis masuk ke nota dan mengurangi stok.
  - Scan plat atau VIN saat check-in. Ini fitur yang dipuji pengguna Shopmonkey karena mempercepat check-in.
- **Inspeksi berfoto cepat:** satu ketukan untuk memilih status warna, satu ketukan kamera, anotasi opsional, dan rekam suara. Tekmetric memasarkan aplikasi mobilenya dengan foto/video dan markup langsung dari HP mekanik, serta klaim memangkas waktu inspeksi setengahnya (klaim vendor).
- **Notifikasi untuk mekanik:** job baru ditugaskan, estimasi disetujui (boleh lanjut), part tiba, dan pelanggan menolak item (berhenti). Hindari notifikasi pemasaran ke mekanik.

### Untuk pemilik
- **Dashboard 1 layar:** pendapatan hari ini/minggu ini, jumlah mobil, ARO, rasio persetujuan (Rp), estimasi menunggu jawaban (dengan tombol "ingatkan via WA"), mobil yang tertahan di kolom Kanban lebih dari X jam, dan kas masuk per metode (tunai/transfer/QRIS).
- **Notifikasi pemilik:** estimasi besar disetujui atau ditolak, diskon melewati batas, comeback tercatat, dan selisih kas saat tutup kasir.
- **Pelajaran dari kompetitor:** keluhan "versi HP tidak menampilkan semua fitur" (Shopmonkey) dan "app leaves quite a bit to be desired" (Tekmetric) menunjukkan bahwa pengalaman HP yang lengkap untuk peran pemilik adalah celah yang nyata.

---

## Detail Topik 5 — Kebiasaan Bengkel dan Pelanggan di Indonesia

### WhatsApp sebagai kanal utama (data Indonesia)
- Laporan **Digital 2027: Indonesia** (We Are Social/Meltwater, survei GWI kuartal II 2026, via ANTARA) mencatat **231 juta pengguna internet (80,2% populasi)**. Laporan itu juga mencatat **WhatsApp dipakai 92,7% pengguna internet usia 16+**, dengan rata-rata waktu di aplikasi 1 jam 55 menit per hari, tertinggi di antara negara dalam laporan tersebut.
- Meta tidak merilis jumlah resmi pengguna WhatsApp Indonesia. Angka "112 juta" (World Population Review, via CNN Indonesia) adalah estimasi pihak ketiga.
- **Implikasi:** link estimasi, laporan inspeksi, nota, dan pengingat harus dikirim lewat WA. SMS atau email hanya cadangan.

### Cara pelanggan menyetujui biaya tambahan
- Praktik yang dianjurkan dan banyak dipakai adalah **kirim foto kerusakan dan harga tambahan lewat WA, lalu tunggu jawaban tertulis**. Kasera menulis: "Kirim foto komponennya dan harga tambahannya lewat chat, dan tunggu jawaban tertulis. Chat itu adalah bukti persetujuan", dan menyebut pekerjaan tambahan mendadak sebagai "sumber sengketa paling sering di bengkel". Kursus Otomotif dan vendor software Starfield menganjurkan hal serupa, termasuk mengirim ulang permintaan persetujuan bila ada pekerjaan tambahan.
- Jaringan besar memakai WA terutama untuk booking. Astra Otoservice memakai "call center 15-000-15 atau Official Whatsapp". Artikel Astra Otoshop tentang gerai Shop & Drive menyebut "Teknisi selalu memberikan konfirmasi sebelum mengambil tindakan" tanpa menjelaskan kanalnya. **Tidak ditemukan SOP publik** jaringan (termasuk Bosch Car Service) yang mendokumentasikan persetujuan via foto/video WA. Bukti yang ada sebagian besar dari blog vendor atau konsultan.
- **Persetujuan lisan via telepon masih umum.** Itulah sebabnya fitur "catat persetujuan telepon" penting agar tetap ada jejak.

### Harapan soal keterbukaan harga
- Ketakutan "getok harga" terdokumentasi di media arus utama:
  - Kompas.com (Agustus 2024): video viral konsumen yang ditagih Rp1,5 juta karena bengkel memasang komponen tanpa konfirmasi harga.
  - Suara.com (Mei 2024): pengendara di Batam ditagih Rp565.000 untuk perbaikan yang dilakukan tanpa konfirmasi.
  - Tempo: kasus Sentul dengan tagihan Rp2,7 juta ditambah biaya tambahan sekitar Rp400 ribu.
  - Contoh-contoh ini kebanyakan kasus bengkel motor, tetapi persepsinya berlaku umum.
- Saran konsumen yang berulang di media: minta estimasi sebelum pengerjaan, minta nota yang merinci jasa dan harga part, minta bukti part yang diganti, dan cek harga part di internet (IDN Times, Guideku).
- Blog Turboly (vendor) menyebut ketakutan "penambahan biaya mendadak tanpa konfirmasi" sebagai salah satu alasan utama orang enggan ke bengkel.
- **Implikasi produk:** nota dan estimasi harus memisahkan jasa dan part per baris, menandai part asli vs aftermarket, dan menyertakan foto part lama. Fitur "daftar harga paket publik" (link katalog paket per model) layak dipertimbangkan.

### Bengkel resmi (ATPM) vs independen/spesialis
- Interval servis berkala yang paling umum adalah **setiap 6 bulan atau 10.000 km, mana yang lebih dulu**, tergantung rekomendasi pabrikan (Otomotifnet via Wheelerblogs, Otomotifo, dan banyak panduan lain).
- Estimasi biaya (indikatif, blog otomotif 2026):
  - Servis ringan 10.000 km: **Rp700.000–Rp1.200.000 di bengkel resmi vs Rp400.000–Rp800.000 di bengkel spesialis** (AffMotor).
  - Servis besar 40.000 km: Rp2–4 juta di bengkel resmi vs Rp1,2–2,5 juta di bengkel spesialis (AffMotor).
  - Caribisnis menyebut bengkel resmi "umumnya 20–50% lebih mahal".
- Pelanggan cenderung bertahan di bengkel resmi selama masa garansi, lalu pindah ke bengkel umum/spesialis untuk mobil yang lebih tua (Caribisnis: "bengkel umum lebih hemat untuk mobil di atas 5 tahun"). Banyak ATPM memberi program gratis jasa servis berkala pada tahun-tahun awal, meski rinciannya berbeda per merek dan sumber yang ditemukan kurang kuat.
- **Implikasi:** bengkel spesialis satu merek bersaing dengan janji "kualitas setara resmi, harga lebih masuk akal, lebih transparan". Pengingat servis sebaiknya menargetkan mobil yang **baru keluar dari masa gratis jasa atau garansi**. Simpan tahun mobil dan tanggal beli di CRM.

### Pengingat servis
- Pengingat servis via WA sudah menjadi fitur standar pemain lokal (BengkelPos, Turboly). Pembeda Anda adalah **prediksi km** dari riwayat odometer, isi pesan yang spesifik model dan item tertunda, serta tombol booking slot langsung.
- **Biaya WhatsApp Business Platform (API) untuk nomor Indonesia (tarif Meta):**
  - Pesan **marketing Rp586,33** dan pesan **utility/authentication Rp356,65** per pesan terkirim, ditambah PPN 11%. Dalam USD: 0,0411 dan 0,0250.
  - Sejak **1 Oktober 2026**, balasan layanan (service message) dikenakan biaya setelah 1.000 pesan gratis per bulan per nomor (Purands, Sleekflow, Tempo).
  - Ada perbedaan antarsumber soal pesan utility di dalam jendela layanan 24 jam. Tempo dan Purands menyebut kini dikenakan biaya mulai pesan pertama, sedangkan ChatMaxima masih menyebutnya gratis. **Periksa halaman harga resmi Meta sebelum menetapkan model biaya.**
  - Perkiraan kasar: bengkel dengan 300 pengingat utility per bulan membayar sekitar 300 × Rp356,65 ≈ Rp107 ribu sebelum PPN. Biaya ini kecil dibanding satu nota servis.
- **Saran arsitektur:** dukung dua mode, yaitu (a) link "klik-untuk-kirim" via WhatsApp Business App gratis (manual, cocok untuk bengkel kecil) dan (b) WhatsApp API untuk otomatisasi. Kategorikan template dengan benar (pengingat servis dan status = utility, promo = marketing).

### QRIS dan pembayaran
- Kebijakan Bank Indonesia yang berlaku **1 Oktober 2026** (ANTARA):
  - MDR QRIS **0% untuk usaha mikro hingga Rp500.000** dan **0,3% di atasnya**.
  - Untuk usaha kecil, menengah, dan besar: **0% hingga Rp100.000** dan **0,7% di atasnya**.
  - MDR ditanggung merchant dan **tidak boleh dibebankan ke konsumen**.
- **Implikasi:** nota bengkel mobil sering di atas Rp500.000. Satu nota Rp1 juta di usaha mikro dikenai Rp3.000, dan di usaha kecil Rp7.000. Software Anda **tidak boleh** menambahkan "biaya QRIS" ke nota pelanggan. QRIS statis tetap layak. Fitur yang berguna adalah pencocokan pembayaran: kasir menandai "QRIS diterima", melampirkan tangkapan layar atau nomor referensi, dan rekonsiliasi harian.

### Pelindungan data pribadi (UU PDP)
- **UU No. 27 Tahun 2022** berlaku penuh sejak Oktober 2024 dan tidak mengecualikan usaha kecil. Bengkel yang menyimpan nomor WA pelanggan untuk follow-up adalah "pengendali data pribadi" (Nalurika, Kolabora).
- Sanksi administratif menurut Pasal 57 meliputi peringatan, penghentian pemrosesan, penghapusan data, dan **denda hingga 2% pendapatan tahunan**. Pasal 46 mewajibkan pemberitahuan tertulis kepada subjek data paling lambat **3×24 jam** bila terjadi kebocoran. Menurut Majapahit Teknologi, lembaga pengawas PDP belum terbentuk saat artikel itu ditulis.
- **Implikasi produk:**
  - Kotak persetujuan terpisah untuk pesan promosi.
  - Opsi berhenti berlangganan via kata kunci WA.
  - Log akses data.
  - Hak hapus/ekspor data pelanggan.
  - Enkripsi dan cadangan.
  - Foto inspeksi yang memperlihatkan plat nomor atau isi kabin juga termasuk data yang perlu dilindungi aksesnya.

---

## Detail Topik 6 — Fitur Paling Berdampak ke Pendapatan (Dampak Terbesar, Usaha Terkecil)

Peringkat ini menggabungkan bukti dampak (sebagian besar data vendor AS) dengan perkiraan usaha implementasi untuk software Anda yang **sudah** punya DVI, estimasi via link, CRM, dan pengingat WA.

| # | Fitur / penyempurnaan | Dampak pendapatan | Usaha | Bukti & catatan |
|---|---|---|---|---|
| 1 | **Standar DVI:** template per model, minimal foto per item kuning/merah, ukuran wajib, urutan Merah→Kuning→Hijau, laporan "nota dengan vs tanpa DVI" | Sangat tinggi | Rendah | AutoVitals: +27% ARO; 20+ foto → ARO 30,4% lebih tinggi; Tekmetric: USD 741 vs USD 612 (AS, vendor) |
| 2 | **Persetujuan per item + revisi estimasi terkunci + catatan persetujuan telepon** | Tinggi (ARO dan kepercayaan) | Rendah | Mencegah sengketa "biaya tambahan tanpa konfirmasi" (Kompas, Suara, Kasera); AutoLeap dikeluhkan karena estimasi "live" bisa berubah |
| 3 | **Pekerjaan tertunda (declined work) + tindak lanjut WA otomatis** | Tinggi | Rendah | Blog ustechautomations.com (2026) menyebut tindak lanjut terstruktur "recovers 10-15% of declined-service revenue, versus around 3% for ad-hoc manual callbacks", tetapi atribusinya tidak konsisten (J.D. Power 2024 di satu bagian, Cox Automotive 2024 di bagian lain); sumber lain menyebut 15–25% (Numa, AS). Data primer J.D. Power 2024 U.S. Aftermarket Service Index (via Ventavid): 51% pelanggan yang menerima foto/video inspeksi menyetujui pekerjaan vs 24% tanpa foto/video |
| 4 | **Pengingat servis prediktif (km/hari dari odometer) + tombol booking slot** | Tinggi (retensi dan jumlah mobil) | Rendah–sedang | Retensi 12 bulan rata-rata AS 50–60% (SideKick360); pemain lokal sudah punya pengingat WA, jadi diferensiasinya ada di akurasi dan konten |
| 5 | **Paket/canned jobs per model + opsi part asli vs aftermarket** | Sedang–tinggi (kecepatan estimasi dan ARO) | Rendah | Bengkel Tekmetric rata-rata punya 101 canned jobs; menulis paket turun dari ~2 menit menjadi <15 detik (Tekmetric Index 2023). Belum ditemukan data kuantitatif tentang opsi bertingkat; perlakukan sebagai hipotesis |
| 6 | **Dashboard KPI HP pemilik** (6 KPI + estimasi menunggu jawaban) | Sedang (tidak langsung) | Rendah | Pemilik bertindak atas apa yang terlihat; Tekmetric menyediakan laporan close ratio per advisor (studi kasus Branch Automotive) |
| 7 | **Permintaan ulasan Google otomatis** setelah nota lunas | Sedang (pelanggan baru) | Rendah | Tekmetric: proses permintaan ulasan Auto-Lab hanya ~30 detik bagi pelanggan; konsumen Indonesia disarankan mengecek rating Google sebelum memilih bengkel (Tempo) |
| 8 | **Pelacakan comeback** (tandai saat check-in, tautkan ke nota dan mekanik) | Sedang (mencegah kebocoran laba) | Rendah | Patokan AS 3–5% (mechanics.app); biaya comeback berupa jasa yang tidak dibayar |
| 9 | **Video pendek di inspeksi dan video perkenalan mekanik** | Sedang | Rendah–sedang | Di Tekmetric video dipakai di <1% inspeksi, peluang diferensiasi; Tekmetric menyarankan video perkenalan mekanik |
| 10 | **Laporan margin part per kategori dan peringatan harga jual di bawah target** | Sedang | Sedang | Bengkel dengan 3 matriks markup mencapai ~35% parts GP (Tekmetric Index 2023, AS) |
| 11 | **Program loyalitas/membership** (kartu member, voucher servis berikutnya) | Rendah–sedang | Sedang | Sudah ditawarkan Turboly dan Bengkel Pintar; bukti dampak yang kredibel tidak ditemukan |
| 12 | **QRIS dinamis / payment gateway / bayar cicil** | Rendah untuk bengkel kecil saat ini | Tinggi | MDR tetap berlaku di atas batas; BNPL di Tekmetric <1% transaksi; tunda |

**Urutan implementasi yang disarankan:**
- **Sprint 1 (penyempurnaan yang sudah ada):** #1, #2, #3.
- **Sprint 2 (berbasis data yang sudah ada):** #4, #5, #8.
- **Sprint 3:** #6, #7, #9.
- **Belakangan:** #10–#12.

---

## Caveats

- **Hampir semua patokan kuantitatif berasal dari AS dan dari vendor software** (Tekmetric, AutoVitals, Detect Auto, BOLT ON) atau blog konsultan. Angka-angka itu korelasional dan cenderung optimistis. Angka seperti "ARO +87%" (rilis Tekmetric) dan "persetujuan naik 70%+" (blog BOLT ON) adalah klaim pemasaran.
- **Data spesifik Indonesia sangat terbatas.** Tidak ada patokan publik untuk ARO, rasio persetujuan, retensi, atau comeback bengkel Indonesia. Tarif jasa per jam dan skema komisi berasal dari forum dan blog vendor. Data margin part bersifat anekdotal. Ulasan aplikasi bengkel lokal di Play Store hanya puluhan, sehingga belum mencerminkan keluhan pasar.
- **Tarif WhatsApp API dan MDR QRIS bisa berubah.** Sumber yang ditemukan berbeda pendapat soal biaya pesan utility di dalam jendela layanan sejak 1 Oktober 2026. Verifikasi ke halaman resmi Meta dan Bank Indonesia sebelum menetapkan harga paket.
- **Rekomendasi terbaik adalah mengukur sendiri.** Bangun analitik "dengan vs tanpa DVI", "rasio persetujuan dalam Rp", dan "pemulihan pekerjaan tertunda" sejak awal. Dengan begitu, Anda bisa menyusun patokan Indonesia pertama dari data pengguna Anda sendiri, yang juga menjadi materi pemasaran.
