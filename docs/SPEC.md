# SPEC — Sistem GBK Garage

> Draf v0.1 · 13 Des 2026. Dibaca bersama `CLAUDE.md`. CLAUDE.md berisi aturan teknis yang wajib, sedangkan dokumen ini berisi *apa* yang dibangun dan *bagaimana perilakunya*.
>
> **Penanda:** `[asumsi]` = keputusan sementara yang boleh dipakai sampai dikoreksi. `[T3]` = menunggu jawaban pertanyaan nomor 3 di bagian 16. Pertanyaan `[T…]` tidak menahan pengerjaan: sampai terjawab, prototipe memakai nilai contoh di bagian 12.1.

---

## 0. Ringkasan produk

**GBK Garage Sirioners** adalah bengkel spesialis Daihatsu Sirion di Kartasura, Sukoharjo. Sistem ini satu aplikasi Next.js yang terdiri dari empat bagian:

| Bagian | Pengguna | Isi |
|---|---|---|
| Website publik | Calon pelanggan, komunitas Sirion | Profil bengkel, layanan & harga, booking servis, ulasan, kontak |
| Toko sparepart | Pembeli (tanpa akun) | Katalog part Sirion, keranjang, checkout, cek ongkir, unggah bukti bayar |
| Portal pelanggan | Pelanggan, lewat link bertoken | Status booking, lacak servis, hasil inspeksi berfoto, persetujuan estimasi, nota, status pesanan, kartu pelanggan, ulasan |
| Dashboard tim (`/admin`) | OWNER, ADMIN, MEKANIK | Booking, papan Kanban, mode mekanik di HP, nota & kasir, stok, pesanan, CRM, keuangan, analitik, SDM, konten, pengaturan |

**Yang diukur (tujuan bisnis):**
- unit masuk per minggu dan berapa yang berasal dari booking online;
- tingkat kedatangan booking (no-show turun);
- nilai pekerjaan tambahan yang disetujui dari hasil inspeksi;
- waktu dari mobil masuk sampai siap diambil;
- pelanggan yang kembali dalam 6 bulan;
- omzet toko online;
- laba bersih per bulan (hanya OWNER).

### Tiga prinsip yang tidak boleh dilanggar

1. **Biaya hanya domain.** Tanpa payment gateway, WhatsApp API, atau layanan berbayar lain. Semua yang "otomatis" dikerjakan oleh aplikasi sendiri, Web Push, atau GitHub Actions.
2. **Manusia yang menekan tombol kirim.** Aplikasi menyiapkan pesan dan link `wa.me`, lalu tim yang mengirim. Tiap klik "Kirim WA" dicatat supaya tim tahu pesan mana yang sudah dikirim.
3. **Pelanggan selalu tahu dan memutuskan.** Pekerjaan tambahan tidak dikerjakan sebelum disetujui. Harga, foto temuan, dan status servis terlihat di portal. Status pembayaran tidak pernah ditulis "berhasil" sebelum diperiksa admin.

---

## 1. Cara kerja Claude Code

1. Baca CLAUDE.md dan bagian SPEC yang relevan sebelum mengerjakan fitur. Catat setiap keputusan yang tidak tertulis di sini ke `docs/DECISIONS.md` (tanggal, keputusan, alasan).
2. Kerjakan per fase (bagian 14). Jangan mengerjakan fitur fase berikutnya lebih dulu.
3. Setiap fase ditutup dengan:
   - `pnpm lint && pnpm typecheck && pnpm test && pnpm build` lolos;
   - e2e Playwright untuk alur kritis fase itu;
   - screenshot layar yang berubah di 360×800 dan 1440×900, direview terhadap checklist 11.8;
   - commit `fase-N: ringkasan`.
4. Development dan test memakai data dummy dari seed (bagian 12). Data asli dimasukkan lewat aplikasi atau impor, tidak lewat chat.
5. **Bahasa:** UI Bahasa Indonesia. Kode, nama variabel, nama model, dan nilai enum dalam bahasa Inggris, kecuali peran `OWNER | ADMIN | MEKANIK` yang mengikuti CLAUDE.md. Label tampilan untuk setiap enum ada di satu file (`lib/labels.ts`), bukan ditulis ulang di komponen.
6. **Jangan menjalankan `pnpm dev` di laptop** (aturan `C:\Claude-Projects\CLAUDE.md`: pernah membuat laptop crash). Verifikasi lewat `pnpm build`. Playwright `webServer` memakai `pnpm build && pnpm start`.
7. **Dependency** yang boleh ditambahkan selain tabel stack di CLAUDE.md, karena memang bagian dari stack itu: `better-auth`, `prisma`/`@prisma/client`, `zod`, `@hookform/resolvers`, `sonner` (toast shadcn), `next-themes` (dark mode), `@serwist/next`, `@aws-sdk/s3-request-presigner` (presigned URL butuh paket ini). Selain itu harus ditanyakan dulu.

---

## 2. Glosarium

| Istilah | Arti |
|---|---|
| WO (perintah kerja) | Satu kunjungan mobil ke bengkel, dari check-in sampai diambil |
| Check-in | Mobil diterima di bengkel: odometer dicatat, WO dibuat |
| Walk-in | Datang tanpa booking |
| Inspeksi digital | Checklist pemeriksaan per item dengan status warna dan foto |
| Estimasi | Daftar pekerjaan/part yang diusulkan beserta harganya, menunggu persetujuan pelanggan |
| Nota | Tagihan final. Satu nota bisa dibayar lebih dari sekali (DP + pelunasan) |
| Penjualan langsung (kasir) | Pembelian part di bengkel tanpa WO |
| Pesanan toko | Pembelian lewat toko online |
| Bukti bayar | Foto/screenshot transfer atau QRIS yang diunggah pelanggan |
| Generasi | Generasi/model Sirion (daftar tetap di kode, `src/config/sirion.ts`, D120) |
| Kartu pelanggan | Halaman `/k/…` berisi kendaraan, riwayat servis, dan poin |
| Pekerjaan tertunda | Item estimasi yang ditolak pelanggan, untuk ditawarkan lagi nanti |
| Tindak lanjut | Pesan beberapa hari setelah servis: menanyakan kondisi mobil dan meminta ulasan |
| HPP | Harga pokok penjualan: jumlah harga modal part yang terjual |
| Piutang | Nota yang belum lunas tetapi mobil/barang sudah diserahkan |
| Plat | Nomor polisi. Disimpan `AD1234XY`, ditampilkan `AD 1234 XY` |

---

## 3. Peran dan matriks izin

Ada tiga peran tim. Pelanggan tidak punya akun; akses mereka hanya lewat link bertoken (bagian 4.2).

Izin dicek di server lewat `requirePermission(user, "<izin>")`. Field sensitif dibuang di `queries.ts` sesuai peran, sehingga tidak ikut terkirim ke browser (CLAUDE.md aturan 6). Field sensitif ditandai 🔒 di bagian 5.

| Area | OWNER | ADMIN | MEKANIK |
|---|---|---|---|
| Booking: lihat, buat, konfirmasi, jadwal ulang, batalkan | ✓ | ✓ | Lihat jadwal hari ini |
| WO: check-in, tugaskan mekanik | ✓ | ✓ | – |
| WO: ubah status, catatan, foto | ✓ | ✓ | Hanya WO yang ditugaskan |
| Inspeksi: isi | ✓ | ✓ | Hanya WO yang ditugaskan |
| Estimasi: susun harga, kirim, catat persetujuan lisan | ✓ | ✓ | Usulkan item tanpa harga |
| Harga jual jasa/part | ✓ | ✓ | Tidak ditampilkan [asumsi] |
| Harga modal, HPP, laba 🔒 | ✓ | – | – |
| Nota: susun, terbitkan, diskon | ✓ | ✓ (diskon ≤ batas di Pengaturan) [T10] | – |
| Nota: batalkan (void) | ✓ | – | – |
| Pembayaran: catat, verifikasi bukti | ✓ | ✓ | – |
| Penjualan langsung (kasir) | ✓ | ✓ | – |
| Produk & jasa: kelola (tanpa harga modal) | ✓ | ✓ | Lihat stok |
| Stok: ambil part untuk WO (scan) | ✓ | ✓ | ✓ |
| Stok: penyesuaian, opname | ✓ | Opname (hasil disetujui OWNER) [asumsi] | – |
| Pembelian stok & supplier 🔒 | ✓ | – [T11] | – |
| Pesanan toko: proses, kirim | ✓ | ✓ | – |
| Keuangan: akun kas, pengeluaran, laporan 🔒 | ✓ | – [T10] | – |
| Pelanggan & kendaraan | ✓ | ✓ | Nama + kendaraan pada WO-nya |
| Pengingat & kampanye WA | ✓ | ✓ | – |
| Loyalti: aturan poin | ✓ | – | – |
| Loyalti: tukar poin di nota | ✓ | ✓ | – |
| Ulasan: moderasi | ✓ | ✓ | – |
| SDM: absensi diri sendiri | ✓ | ✓ | ✓ |
| SDM: kelola absensi semua orang | ✓ | ✓ | – |
| SDM: gaji, komisi, kasbon 🔒 | ✓ | – | – [T9] |
| Konten website | ✓ | ✓ | – |
| Analitik operasional (jumlah, waktu, rasio) | ✓ | ✓ | – |
| Analitik keuangan 🔒 | ✓ | – | – |
| Pengaturan: profil, jam buka, template WA | ✓ | ✓ | – |
| Pengaturan: pengguna, rekening, loyalti, batas diskon | ✓ | – | – |
| Audit log, ekspor keuangan | ✓ | – | – |

---

## 4. Peta rute

### 4.1 Publik (static/ISR, `revalidatePath` setelah data diubah dari admin)

| Rute | Isi |
|---|---|
| `/` | Beranda: siapa GBK Garage, layanan utama, harga mulai, ulasan terpilih, tombol booking, lokasi |
| `/layanan` | Daftar jasa & paket servis beserta harga (dari katalog jasa) |
| `/booking` | Formulir booking berbasis slot (dinamis, bukan ISR) |
| `/toko`, `/toko/[kategori]`, `/toko/p/[slug]` | Katalog part, filter generasi Sirion |
| `/keranjang`, `/checkout` | Keranjang disimpan di `localStorage`; checkout membuat pesanan |
| `/ulasan` | Ulasan pelanggan yang sudah dimoderasi |
| `/kontak` | Alamat, peta (link Google Maps), jam buka, tombol WA |
| `/privasi` | Kebijakan privasi (data yang dikumpulkan dan untuk apa) |
| `/ketentuan` | Garansi servis, pengiriman, retur [T12] |

SEO: metadata per halaman, JSON-LD `AutoRepair` + `Product`, `sitemap.xml`, `robots.txt`, gambar OG statis.

Stok di halaman produk tidak ditampilkan sebagai angka, hanya **Tersedia / Stok terbatas / Habis** [asumsi]. Halaman produk di-revalidate hanya saat statusnya berpindah, bukan setiap mutasi stok. Checkout tetap mengecek stok sebenarnya.

### 4.2 Portal pelanggan (bertoken, dinamis, `noindex`)

| Rute | Isi | Masa berlaku token [asumsi] |
|---|---|---|
| `/b/[token]` | Status booking, jadwal, lokasi, tambah ke kalender (`.ics`), batalkan | Sampai 7 hari setelah jadwal |
| `/s/[token]` | Lacak servis (polling 30 detik), hasil inspeksi berfoto, persetujuan estimasi, nota, cara bayar, unggah bukti bayar | Sampai 90 hari setelah WO selesai |
| `/o/[token]` | Status pesanan toko, cara bayar, batas waktu bayar, unggah bukti bayar, nomor resi | Sampai 30 hari setelah pesanan selesai |
| `/k/[token]` | Kartu pelanggan: kendaraan, riwayat servis, perkiraan servis berikutnya, poin, QR pelanggan | Tanpa batas, bisa diganti (rotate) admin |
| `/r/[token]` | Formulir ulasan | 30 hari |

Aturan token: minimal 32 karakter acak dari `lib/token.ts` (32 byte → base64url). Disimpan apa adanya dengan indeks unik, karena link perlu dibuat ulang untuk pesan WA; admin bisa mengganti token kalau link bocor. Token kedaluwarsa dicek saat diakses (lazy), tanpa menunggu cron. Halaman untuk token kedaluwarsa atau tidak dikenal tampil sama, supaya tidak membocorkan keberadaan data.

### 4.3 Dashboard `/admin` (wajib login)

| Rute | Isi |
|---|---|
| `/admin` | **Hari Ini**: booking hari ini, WO aktif per status, bukti bayar menunggu diperiksa, pesanan baru, stok di bawah minimum, pengingat yang perlu dikirim. OWNER juga melihat omzet & laba hari ini |
| `/admin/booking` | Tampilan hari/minggu dengan kapasitas slot, daftar, detail |
| `/admin/bengkel` | Papan Kanban WO |
| `/admin/wo/[id]` | Detail WO: timeline, inspeksi, estimasi, part, nota |
| `/admin/mekanik` | Mode mekanik untuk HP (bagian 7.4) |
| `/admin/kasir` | Penjualan langsung |
| `/admin/nota`, `/admin/nota/[id]`, `/admin/nota/[id]/cetak` | Daftar nota, detail, halaman cetak |
| `/admin/pembayaran` | Antrean verifikasi bukti bayar |
| `/admin/pesanan` | Pesanan toko |
| `/admin/produk`, `/admin/layanan` | Katalog part dan jasa |
| `/admin/stok` | Mutasi, opname, reservasi aktif |
| `/admin/pembelian`, `/admin/supplier` | Pembelian stok (OWNER) |
| `/admin/pelanggan`, `/admin/pelanggan/[id]` | CRM |
| `/admin/pengingat`, `/admin/kampanye` | Antrean pesan WA |
| `/admin/ulasan` | Moderasi ulasan |
| `/admin/keuangan` | Akun kas, pengeluaran, laporan (OWNER) |
| `/admin/analitik` | Grafik operasional; tab keuangan untuk OWNER |
| `/admin/tim` | Karyawan, absensi, gaji |
| `/admin/konten` | Isi website |
| `/admin/pengaturan` | Profil bengkel, jam & slot, rekening & QRIS, template WA, template inspeksi, loyalti, pengguna |
| `/admin/audit` | Audit log (OWNER) |

### 4.4 API

| Rute | Fungsi |
|---|---|
| `POST /api/ongkir` | Cek ongkir (key hanya di server, cache 24 jam) |
| `POST /api/upload-sign` | Presigned PUT URL untuk foto (bagian 10.3) |
| `POST /api/push/subscribe` | Simpan/hapus langganan Web Push |
| `GET /api/poll/[scope]` | Versi data untuk polling (bagian 13) |
| `POST /api/cron/daily` | Tugas harian (bagian 9) |
| `GET /api/export/[laporan]` | CSV, dicek izinnya per laporan |
| `GET /media/[...key]` | Redirect ke presigned GET URL foto |

---

## 5. Skema data

Notasi ringkas: model, lalu field. `?` = opsional. 🔒 = hanya untuk OWNER. Semua model punya `createdAt`/`updatedAt` kecuali disebut lain. Uang selalu `Int` rupiah. Waktu disimpan dalam UTC dan ditampilkan dalam Asia/Jakarta.

```
// ── Inti ──
User              id, name, email (unik), role: OWNER|ADMIN|MEKANIK, active, mustChangePassword, employeeId?
                  // + tabel Better Auth: session, account, verification
Setting           key (PK), value Json, updatedById
AuditLog          id, at, actorId?, action, entity, entityId, diff Json?, ip?
RateLimit         key (PK, "<scope>:<ip>:<window>"), count, expiresAt
Counter           key (PK, mis. "N2612"), value                 // nomor dokumen per bulan
Media             id, key (unik), kind: INSPECTION|PROOF|PRODUCT|CONTENT|RECEIPT, variant: FULL|THUMB,
                  bytes, width, height, ownerType?, ownerId?, confirmedAt?
PushSubscription  id, userId, endpoint (unik), p256dh, auth, userAgent
Notification      id, userId?, role?, title, body, href, readAt?   // pusat notifikasi + sumber Web Push
CronRun           job + runDate (unik), startedAt, finishedAt?, result Json?
WaLog             id, templateKey, customerId?, entity, entityId, sentById, at

// ── CRM ──
Customer          id, name, phone (unik, 62…), email?, address?, notes?, tags String[],
                  source: WEBSITE|WALK_IN|REFERRAL|COMMUNITY|OTHER, waOptOut, cardToken (unik)
Vehicle           id, customerId, plate (unik), generation, year?, transmission: MT|AT, color?, vin?,
                  lastOdometer?, lastServiceAt?, notes?

// ── Booking ──
Booking           id, code, token, tokenExpiresAt, customerId, vehicleId, slotStart, slotMinutes,
                  serviceItemIds String[], complaint?, status, source: WEBSITE|ADMIN,
                  confirmedAt?, cancelReason?, workOrderId?
BlockedDate       date (PK), reason

// ── Bengkel ──
ServiceItem       id, name, slug, category, kind: SERVICE|PACKAGE, price, durationMin, description?,
                  showOnWebsite, active, sortOrder
PackageComponent  packageId, productId?, serviceItemId?, qty
WorkOrder         id, code, token, tokenExpiresAt?, bookingId?, customerId, vehicleId, odometerIn,
                  complaint, status, promisedAt?, startedAt?, readyAt?, pickedUpAt?, pickedUpUnpaid
WorkOrderMechanic workOrderId, userId
WorkOrderEvent    id, workOrderId, at, type: STATUS|NOTE|PHOTO, fromStatus?, toStatus?, note?,
                  isPublic, actorId?
Inspection        id, workOrderId (unik), templateVersion, completedAt?, completedById?
InspectionItem    id, inspectionId, group, label, status: OK|ATTENTION|URGENT|NOT_CHECKED,
                  note?, measurement?, mediaIds String[], sortOrder
Estimate          id, workOrderId, round, status: DRAFT|SENT|RESPONDED, sentAt?, respondedAt?,
                  respondedVia: PORTAL|PHONE|IN_PERSON?, responderName?, responderIp?
EstimateItem      id, estimateId, kind: LABOR|PART, serviceItemId?, productId?, description, qty,
                  unitPrice, priority: URGENT|RECOMMENDED, inspectionItemId?,
                  decision: PENDING|APPROVED|DECLINED, proposedById?

// ── Katalog & stok ──
ProductCategory   id, name, slug, sortOrder
Product           id, sku (unik), barcode? (unik), name, slug, categoryId, brand?,
                  compatibleGenerations String[], unit, price, costAvg 🔒, onHand, minStock,
                  weightGram, showInStore, description?, mediaIds String[], active
StockMovement     id, productId, at, type: PURCHASE|SALE|WORKORDER|ADJUSTMENT|OPNAME|RETURN,
                  qty (+/-), unitCost? 🔒, refType?, refId?, note?, actorId
StockReservation  id, productId, qty, refType: ORDER|WORKORDER, refId,
                  status: ACTIVE|RELEASED|COMMITTED, expiresAt?
Supplier          id, name, phone?, address?, notes?
Purchase 🔒        id, code, supplierId, date, total, accountId?, paidAt?, note?, invoiceMediaId?
PurchaseItem 🔒    id, purchaseId, productId, qty, unitCost
StockOpname       id, startedAt, finishedAt?, status: OPEN|SUBMITTED|APPROVED, actorId, approvedById?
StockOpnameItem   opnameId, productId, systemQty, countedQty?

// ── Penjualan & pembayaran ──
Invoice           id, code, source: WORKORDER|ORDER|COUNTER, workOrderId?, orderId?, customerId?,
                  status, subtotal, discount, pointsRedeemed, pointsValue, total, paidTotal,
                  issuedAt?, voidedAt?, voidReason?
InvoiceItem       id, invoiceId, kind: LABOR|PART, serviceItemId?, productId?, description, qty,
                  unitPrice, discount, unitCostSnapshot 🔒, mechanicIds String[]
Payment           id, invoiceId, method: CASH|TRANSFER|QRIS, amount, status, accountId?,
                  proofMediaId?, submittedBy: CUSTOMER|STAFF, receivedById?, verifiedById?,
                  verifiedAt?, rejectReason?
Order             id, code, token, invoiceId, customerId, fulfillment: SHIP|PICKUP, address Json?,
                  destinationId?, courier?, courierService?, weightGram, shippingCost, status,
                  expiresAt, trackingNumber?, shippedAt?, notes?
OrderItem         id, orderId, productId, nameSnapshot, qty, unitPrice
OngkirCache       key (PK, "<tujuan>:<kelompok berat>"), payload Json, expiresAt

// ── Keuangan 🔒 ──
CashAccount       id, name, kind: CASH|BANK, accountNumber?, active
CashEntry         id, accountId, date, direction: IN|OUT, amount,
                  kind: PAYMENT|EXPENSE|PURCHASE|TRANSFER|PAYROLL|REFUND|ADJUSTMENT, refId?, note?, actorId
ExpenseCategory   id, name
Expense           id, date, categoryId, amount, accountId, note?, receiptMediaId?, actorId

// ── Loyalti, ulasan, pengingat ──
PointEntry        id, customerId, delta, reason: EARN|REDEEM|ADJUST|REVERSAL, invoiceId?, note?, at
Review            id, token, tokenExpiresAt, workOrderId?, orderId?, customerId, rating?, comment?,
                  allowPublish, status: AWAITING|PENDING|PUBLISHED|HIDDEN, publishedName?, submittedAt?
ServiceReminder   id, vehicleId, kind: PERIODIC|FOLLOW_UP|DECLINED_WORK, dueDate,
                  status: QUEUED|SENT|BOOKED|SKIPPED, sentAt?, sentById?, note?
                  // unik (vehicleId, kind, dueDate) supaya cron idempoten
Campaign          id, name, templateKey, filter Json, createdById
CampaignRecipient campaignId, customerId, status: QUEUED|SENT|SKIPPED, sentAt?

// ── SDM ──
Employee          id, name, phone?, position, userId?, baseSalary 🔒, commissionPct 🔒, joinedAt, active
Attendance        id, employeeId, date, checkIn?, checkOut?, status: PRESENT|LEAVE|SICK|ABSENT|OFF, note?
CashAdvance 🔒     id, employeeId, date, amount, payrollId?
Payroll 🔒         id, employeeId, periodStart, periodEnd, base, commission, bonus, deductions, total,
                  paidAt?, accountId?

// ── Konten ──
ContentBlock      key (PK, mis. "home.hero"), data Json
Faq               id, question, answer, sortOrder, published
GalleryItem       id, mediaId, caption?, sortOrder, published
```

**Pemetaan ke `modules/<domain>/` (CLAUDE.md):**

| Modul | Model dan logika |
|---|---|
| `booking` | Booking, BlockedDate, mesin slot |
| `workorder` | WorkOrder, WorkOrderMechanic, WorkOrderEvent, Kanban, check-in |
| `inspection` | Inspection, InspectionItem, Estimate, EstimateItem |
| `catalog` | ServiceItem, PackageComponent, ProductCategory, Product (data katalog) |
| `inventory` | StockMovement, StockReservation, Supplier, Purchase, StockOpname (lewat `lib/stock.ts`) |
| `order` | Invoice, InvoiceItem, Payment, Order, OrderItem, kasir, OngkirCache |
| `finance` | CashAccount, CashEntry, Expense, laporan |
| `crm` | Customer, Vehicle, ServiceReminder, Campaign |
| `loyalty` | PointEntry, kartu pelanggan |
| `hr` | Employee, Attendance, CashAdvance, Payroll |
| `content` | ContentBlock, Faq, GalleryItem, Review (moderasi & tampil) |
| `notify` | Template WA, WaLog, PushSubscription, Notification |
| `settings` | Setting, User (kelola akun tim) |

Snapshot harga modal untuk pesanan toko tersimpan di `InvoiceItem` milik nota pesanan itu (setiap pesanan punya satu nota), sehingga aturan 11 CLAUDE.md berlaku sama untuk WO, kasir, dan toko.

**Nomor dokumen:** `B2612-0001` (booking), `W2612-0001` (WO), `N2612-0001` (nota), `T2612-0001` (pesanan toko), `P2612-0001` (pembelian). Format: prefiks + YYMM + urutan 4 digit, diambil dari `Counter` di dalam transaksi yang sama.

---

## 6. Aturan bisnis inti (`modules/*/service.ts`, wajib unit test)

### 6.1 Normalisasi

| Data | Masukan | Disimpan | Ditampilkan |
|---|---|---|---|
| Nomor HP | `0812-3456-789`, `+62 812…`, `62812…` | `628123456789` | `0812-3456-789` |
| Plat | `ad 1234 xy`, `AD1234XY` | `AD1234XY` | `AD 1234 XY` (spasi di batas huruf–angka) |
| Uang | `1.250.000`, `1250000` | `1250000` | `Rp1.250.000`; kartu ringkasan boleh `Rp12,5 jt` |
| Tanggal | — | UTC | `Sen, 15 Des 2026 · 09.00 WIB` |
| Rentang tanggal | — | — | `1 Des 2026 - 31 Des 2026` |

Nomor HP yang tidak valid setelah dinormalisasi ditolak dengan pesan di kolomnya. Pelanggan dicocokkan berdasarkan nomor HP; kendaraan berdasarkan plat. Dua-duanya hanya untuk mencocokkan data di admin. Portal tetap hanya bisa dibuka lewat token.

### 6.2 Slot booking

- Konfigurasi di Setting `booking.schedule` [T1]:
  - jam buka per hari (mis. Sen–Sab 08.00–16.00, Minggu tutup) [asumsi];
  - jeda istirahat (mis. 12.00–13.00; Jumat 11.30–13.00) [asumsi];
  - panjang slot 60 menit dan kapasitas per slot 2 mobil [asumsi];
  - booking paling cepat 2 jam ke depan, paling jauh 30 hari ke depan [asumsi].
- Tanggal tutup (libur, acara) disimpan di `BlockedDate`.
- Slot terpakai = booking berstatus `PENDING` atau `CONFIRMED` di slot itu. Walk-in tidak mengurangi kapasitas slot, tetapi terlihat di tampilan hari agar admin bisa menahan konfirmasi.
- **Konkurensi:** pembuatan booking berjalan dalam transaksi dengan `pg_advisory_xact_lock(hash(slotStart))`, lalu kapasitas dihitung ulang. Dua permintaan bersamaan untuk sisa 1 kapasitas → satu berhasil, satu mendapat pesan "Slot ini baru saja terisi. Pilih jam lain."
- Booking dari website berstatus `PENDING` dan baru final setelah admin konfirmasi [asumsi]. Admin bisa membuat booking langsung `CONFIRMED`.

**Status booking:**

| Enum | Label | Ke |
|---|---|---|
| `PENDING` | Menunggu konfirmasi | `CONFIRMED`, `CANCELLED` |
| `CONFIRMED` | Terkonfirmasi | `CHECKED_IN`, `CANCELLED`, `NO_SHOW` |
| `CHECKED_IN` | Sudah datang | — (WO dibuat) |
| `CANCELLED` | Dibatalkan | — |
| `NO_SHOW` | Tidak datang | — |

Pelanggan bisa membatalkan dari `/b/` sampai H-1 pukul 18.00 [asumsi]. Jadwal ulang dilakukan lewat WA, oleh admin.

### 6.3 Work order dan papan Kanban

| Enum | Label (kolom Kanban) | Ke | Siapa |
|---|---|---|---|
| `QUEUED` | Antre | `IN_PROGRESS`, `INSPECTING` (pilihan "Periksa Dulu") | semua |
| `INSPECTING` | Diperiksa (label di kolom Dikerjakan) | `IN_PROGRESS`, `AWAITING_APPROVAL` | semua |
| `AWAITING_APPROVAL` | Menunggu persetujuan (label di kolom Dikerjakan) | `IN_PROGRESS` (otomatis saat estimasi direspons) | sistem, OWNER/ADMIN |
| `IN_PROGRESS` | Dikerjakan | `READY`, `WAITING_PARTS` | semua |
| `WAITING_PARTS` | Menunggu part (label di kolom Dikerjakan) | `IN_PROGRESS` | semua |
| `QC` | Cek akhir (tidak dipakai lagi sejak D121; WO lama tetap bisa diteruskan) | `READY`, `IN_PROGRESS` | semua |
| `READY` | Siap Diambil | `DONE` | OWNER/ADMIN |
| `DONE` | Selesai (keluar dari papan) | — | — |
| `CANCELLED` | Dibatalkan | — | OWNER/ADMIN |

- Pindah kolom dengan drag (dnd-kit) atau tombol. Transisi yang tidak sah ditolak di server, dan kartu kembali ke kolom semula dengan toast.
- Setiap perubahan status menulis `WorkOrderEvent`. Event dengan `isPublic` tampil di timeline `/s/`.
- `READY`: draf nota dibuat dari item estimasi `APPROVED`; reservasi part dikomit menjadi `StockMovement` keluar.
- `DONE` butuh nota `PAID`. Kalau pelanggan mengambil mobil sebelum lunas, OWNER/ADMIN memilih "Diambil, belum lunas" (`pickedUpUnpaid`) dan nota masuk daftar piutang.
- Kartu WO di papan menampilkan: chip plat, generasi, nama pelanggan, mekanik, waktu sejak status terakhir, dan penanda estimasi (menunggu/disetujui sebagian).

### 6.4 Inspeksi dan estimasi

- Template inspeksi disimpan di Setting `inspection.template` dan bisa diedit OWNER [asumsi isi awal]: Mesin & oli, Pendinginan, Rem, Kaki-kaki & suspensi, Ban (dengan ketebalan alur), Kelistrikan & aki, AC, Body & lampu. Perubahan template menaikkan `templateVersion`; inspeksi lama tetap memakai versi yang lama.
- Status item: `OK` Baik (hijau) · `ATTENTION` Perlu perhatian (kuning) · `URGENT` Segera ditangani (merah) · `NOT_CHECKED` Tidak dicek. Setiap item boleh punya catatan, ukuran, dan maksimal 4 foto [asumsi].
- Item kuning/merah bisa dijadikan baris estimasi dengan satu klik. Mekanik mengusulkan item tanpa harga, lalu admin melengkapi harga dan mengirim estimasi.
- **Persetujuan:** pelanggan mencentang item di `/s/`, lalu menekan "Setujui X pekerjaan". Item yang tidak dicentang tercatat `DECLINED`. Waktu, IP, dan nama yang diketik pelanggan disimpan. Admin juga bisa mencatat persetujuan lisan (telepon/di tempat) dengan catatan.
- Item `APPROVED` dikunci. Temuan baru dibuat sebagai estimasi ronde berikutnya; tidak boleh menambah item yang ditagihkan ke ronde yang sudah direspons.
- Part di item `APPROVED` langsung direservasi. Kalau stok tidak cukup, WO bisa dipindah ke `WAITING_PARTS`.
- Item `DECLINED` masuk antrean pengingat `DECLINED_WORK` 30 hari kemudian [asumsi].

### 6.5 Stok (`lib/stock.ts`)

- `available = onHand − Σ reservasi ACTIVE yang belum kedaluwarsa`. Reservasi kedaluwarsa tidak ikut dihitung meskipun cron belum berjalan.
- `reserve()` gagal kalau `available < qty`. `adjustStock()` gagal kalau `onHand` akan menjadi minus. Keduanya mengunci baris produk (`SELECT … FOR UPDATE`) dan menulis `StockMovement` dalam transaksi yang sama.
- Titik komit (barang keluar fisik):
  - WO: saat `READY`;
  - pesanan toko: saat pembayaran diverifikasi dan status menjadi `PROCESSING`;
  - kasir: saat nota diterbitkan.
- **Harga modal rata-rata bergerak** saat pembelian masuk: `costAvg = (onHand × costAvg + qty × unitCost) / (onHand + qty)`, dibulatkan ke rupiah.
- Pembelian stok menambah persediaan dan mencatat kas keluar `PURCHASE`, **bukan** pengeluaran (CLAUDE.md aturan 11).
- Opname: hitung fisik (scan barcode di HP) → selisih diajukan → setelah disetujui OWNER, dibuat `StockMovement` tipe `OPNAME`.
- Satuan part adalah bilangan bulat (pcs, botol 1 L, set) [asumsi]. Oli dijual per botol, bukan per liter curah.

### 6.6 Nota dan pembayaran

- `subtotal = Σ (qty × unitPrice − discount baris)`; `total = subtotal − discount nota − pointsValue`. Tidak ada PPN [T7].
- `unitCostSnapshot` diisi dari `costAvg` saat nota **diterbitkan**, bukan saat draf.
- Status nota diturunkan dari pembayaran berstatus `ACCEPTED`:

| Enum | Label |
|---|---|
| `DRAFT` | Draf |
| `UNPAID` | Belum dibayar |
| `PARTIAL` | Dibayar sebagian |
| `PAID` | Lunas |
| `VOID` | Dibatalkan |

- Pembayaran oleh staf (tunai, atau transfer yang sudah dicek di mutasi rekening) langsung `ACCEPTED`. Bukti bayar dari pelanggan dibuat `PENDING_REVIEW` dan tidak mengubah status nota sampai diterima admin.
- Pembayaran `ACCEPTED` menulis `CashEntry` masuk ke akun kas yang dipilih. QRIS statis masuk ke rekening bank penampungnya [T6].
- Lebih bayar tidak diterima; kembalian tunai dihitung di layar kasir, tidak disimpan sebagai saldo.
- **Void** (OWNER): wajib alasan; poin dibatalkan (`REVERSAL`). Kalau barang dikembalikan, stok masuk lagi (`RETURN`), dan pembayaran yang sudah diterima dicatat sebagai `REFUND`.

### 6.7 Pesanan toko

| Enum | Label | Catatan |
|---|---|---|
| `AWAITING_PAYMENT` | Menunggu pembayaran | Stok direservasi sampai `expiresAt` (24 jam) [asumsi] |
| `PAYMENT_REVIEW` | Bukti bayar diperiksa | Batas waktu berhenti selama bukti diperiksa |
| `PROCESSING` | Dikemas | Stok dikomit |
| `SHIPPED` | Dikirim | Nomor resi wajib |
| `READY_FOR_PICKUP` | Siap diambil | Untuk ambil di bengkel |
| `COMPLETED` | Selesai | |
| `EXPIRED` | Kedaluwarsa | Belum ada bukti bayar sampai batas waktu |
| `CANCELLED` | Dibatalkan | |

- Checkout: nama, nomor HP, pilihan kirim/ambil, alamat (kalau kirim), kurir & layanan dari cek ongkir. Pembeli dicocokkan ke `Customer` lewat nomor HP.
- Bukti bayar ditolak → kembali `AWAITING_PAYMENT` dengan batas waktu baru 24 jam, dan alasan penolakan tampil di `/o/`.
- Ongkir: cache 24 jam per (tujuan + kelompok berat 1 kg). Kalau API gagal, checkout tetap bisa dilanjutkan dengan pilihan "Tanya ongkir via WA": pesanan dibuat dengan ongkir belum ditentukan, lalu admin mengisinya sebelum pelanggan membayar [asumsi]. Penyedia API ongkir [T5].

### 6.8 Loyalti [T8]

Seluruh angka di bawah adalah [asumsi] sampai T8 terjawab.
- Poin didapat saat nota `PAID`: 1 poin per Rp10.000 dari total setelah diskon. Ongkir tidak dihitung.
- Tukar: 1 poin = Rp100, maksimal 50% dari subtotal nota. Hanya ADMIN/OWNER yang bisa memproses penukaran, di nota.
- Poin tidak kedaluwarsa di v1. Saldo = Σ `PointEntry.delta`.

### 6.9 Pengingat servis

- Interval servis berkala default 6 bulan atau 10.000 km, mana yang lebih dulu (anjuran resmi Daihatsu untuk Sirion, D120).
- Perkiraan km memakai rata-rata km per hari dari riwayat odometer kendaraan itu (minimal 2 catatan). Tanpa riwayat itu, perkiraan memakai waktu saja.
- Cron harian membuat `ServiceReminder` 7 hari sebelum jatuh tempo, `FOLLOW_UP` 3 hari setelah mobil diambil, dan `DECLINED_WORK` (6.4).
- Pelanggan dengan `waOptOut` dilewati.
- Antrean di `/admin/pengingat`: satu klik membuka `wa.me` dengan template terisi, lalu status berubah menjadi `SENT` dan `WaLog` tercatat.

### 6.10 Komisi mekanik [T9]

[asumsi] Komisi = `commissionPct` × nilai baris jasa pada nota `PAID`, dibagi rata antar mekanik yang tercatat di baris itu. Dihitung saat menyusun penggajian, bukan disimpan per nota.

### 6.11 Laporan keuangan 🔒

- **Pendapatan** = Σ total nota `PAID`/`PARTIAL` per tanggal terbit (jasa dan part dipisah).
- **HPP** = Σ `qty × unitCostSnapshot` baris part.
- **Laba kotor** = pendapatan − HPP.
- **Beban** = pengeluaran + gaji yang dibayar.
- **Laba bersih** = laba kotor − beban.
- Arus kas per akun dihitung dari `CashEntry`. Pembelian stok tampil di arus kas, tidak di laba rugi.
- Piutang = nota `UNPAID`/`PARTIAL` yang sudah diterbitkan.
- Semua laporan bisa difilter per periode dan diekspor CSV.

---

## 7. Fitur dan layar

### 7.1 Website publik

- Beranda menjawab tiga hal di layar pertama: bengkel apa, ada di mana, dan bagaimana cara booking. Foto asli bengkel, bukan stok foto [T13].
- Tombol WA melayang di HP; isi pesannya menyebut halaman yang sedang dibuka.
- Harga di `/layanan` diambil dari katalog jasa (`showOnWebsite`), dengan teks "harga mulai" kalau harga tergantung kondisi.
- Ulasan hanya tampil kalau pelanggan mencentang izin tampil dan admin sudah memoderasi. Nama ditampilkan singkat, misalnya "Budi S.".

### 7.2 Booking

Langkah di HP (satu kolom):
1. Pilih layanan (boleh lebih dari satu) dan tulis keluhan.
2. Pilih tanggal, lalu jam. Slot penuh terlihat tetapi tidak bisa dipilih.
3. Isi data: nama, nomor HP, plat, generasi Sirion, tahun (opsional).
4. Ringkasan → "Kirim booking".

Hasilnya halaman `/b/[token]` dengan status "Menunggu konfirmasi". Ada tombol "Kabari bengkel via WA" yang membuka `wa.me` ke nomor bengkel dengan pesan berisi kode booking. Formulir memakai honeypot dan rate limit 5 permintaan per IP per jam [asumsi]. Tim menerima Web Push.

### 7.3 Lacak servis (`/s/[token]`)

- **Kepala:** chip plat, status saat ini dalam kalimat ("Sedang dikerjakan"), perkiraan selesai kalau diisi.
- **Timeline** event publik.
- **Hasil inspeksi:** ringkasan jumlah hijau/kuning/merah, lalu item kuning dan merah dengan foto (tap untuk memperbesar). Item hijau dilipat.
- **Estimasi:** dikelompokkan *Segera ditangani* dan *Disarankan*, dengan centang per item dan total yang berubah. Dialog konfirmasi: "Setujui 3 pekerjaan senilai Rp1.250.000? Pekerjaan yang tidak dicentang tidak dikerjakan." Bisa menyetujui sebagian atau tidak sama sekali.
- **Nota dan cara bayar** setelah nota terbit: rekening, gambar QRIS, tombol salin nomor rekening, unggah bukti bayar, link cetak/simpan PDF.
- Polling 30 detik, berhenti saat tab tidak terlihat.

### 7.4 Mode mekanik (`/admin/mekanik`, HP)

- **Tugas saya:** daftar WO yang ditugaskan, diurutkan status.
- **Scan QR** di kartu WO (`@zxing/browser`) langsung membuka WO tersebut.
- **Inspeksi:** satu item per layar, tombol status besar (Baik / Perlu perhatian / Segera ditangani), kamera langsung, catatan suara-ke-teks dari keyboard HP. Navigasi geser/next.
- **Usulkan pekerjaan** dari item kuning/merah.
- **Ambil part:** scan barcode part. Part yang tidak ada di estimasi yang disetujui ditolak dengan pesan "Part ini belum ada di estimasi yang disetujui. Minta admin menambahkannya."
- **Ubah status:** Mulai Kerja, Menunggu Part, Selesai, Siap Diambil (langsung ke Siap Diambil; pemilik mendapat notifikasi, D121).
- **Absen** masuk/pulang.
- Target sentuh ≥ 44 px, bisa dipakai satu tangan, tidak ada tabel lebar.
- Upload foto punya antrean ulang di sisi browser kalau sinyal putus.

### 7.5 Papan Kanban (`/admin/bengkel`)

Tiga kolom (D121): Antre, Dikerjakan, Siap Diambil. Diperiksa, Menunggu persetujuan, dan Menunggu part tampil sebagai label di kartu kolom Dikerjakan. Filter mekanik dan generasi. Polling 15 detik. Klik kartu membuka panel samping detail WO. Kartu WO berQR bisa dicetak (ukuran kartu nama) untuk digantung di spion atau dikaitkan ke kunci.

### 7.6 Kasir dan nota

- **Kasir:** cari/scan part atau jasa, ubah jumlah, pilih pelanggan (opsional), diskon, tukar poin, metode bayar, kembalian. Shortcut keyboard lengkap.
- **Halaman cetak nota** memakai print CSS: A5 dan struk 80 mm [T12]. Isinya identitas bengkel, nomor nota, plat, odometer, rincian, pembayaran, sisa tagihan, garansi, dan QR ke `/s/`. "Simpan sebagai PDF" lewat dialog cetak browser.

### 7.7 Toko online

- Grid produk dengan filter kategori dan generasi Sirion. Kartu produk: foto, nama, harga, label kecocokan generasi, status stok.
- Detail produk: foto (galeri ringan), kecocokan generasi, deskripsi, berat, tombol "Tambah ke keranjang".
- Checkout satu halaman dengan ringkasan yang selalu terlihat di desktop.

### 7.8 CRM

- **Profil pelanggan:** kontak, kendaraan, riwayat WO & nota, poin, pekerjaan tertunda, pesan WA yang pernah dikirim, catatan, tag.
- **Segmen siap pakai:** jatuh tempo servis, tidak datang > 6 bulan, punya pekerjaan tertunda, pelanggan baru 30 hari terakhir.
- **Kampanye:** pilih segmen + template → daftar penerima → kirim satu per satu lewat `wa.me` (bukan massal). Progres tersimpan, jadi bisa dilanjutkan esok hari.

### 7.9 Analitik

- **Operasional (OWNER, ADMIN):** unit masuk, booking vs walk-in, tingkat kedatangan, rata-rata waktu per status, tingkat persetujuan estimasi (jumlah item), jasa terbanyak, part terlaris (jumlah), rata-rata rating, pelanggan baru vs kembali.
- **Keuangan (OWNER):** omzet, laba kotor/bersih, nilai nota rata-rata, nilai persetujuan estimasi, margin per kategori part, stok lambat (tidak bergerak 90 hari) beserta nilainya, piutang.
- Setiap grafik menampilkan periode dan jumlah data (*n*). Angka KPI disertai perbandingan dengan periode sebelumnya (▲/▼ + nilai).

### 7.10 SDM

- **Absensi:** mekanik menekan Masuk/Pulang di HP; admin bisa mengoreksi dengan catatan, dan koreksi tercatat di audit log.
- **Penggajian (OWNER):** gaji pokok prorata + komisi + bonus − kasbon. Hasilnya slip gaji yang bisa dicetak, dan kas keluar `PAYROLL` saat dibayar.

### 7.11 Detail premium (berlaku di semua layar)

- **Command palette** (⌘K / Ctrl+K) berisi navigasi, aksi cepat (booking baru, check-in, kasir), dan pencarian pelanggan/plat/nota/produk.
- **Shortcut:** `?` lembar bantuan, `/` fokus ke pencarian, `g` lalu `b`/`k`/`n` untuk ke booking/Kanban/nota.
- **Optimistic update** untuk pindah kolom Kanban, centang inspeksi, dan tandai terkirim. Kalau server menolak, perubahan dikembalikan dan muncul toast.
- **Undo** lewat toast untuk aksi yang bisa dibatalkan (mis. hapus draf item estimasi).
- Setiap halaman punya skeleton, empty state yang mengarahkan ke aksi berikutnya, dan state error dengan tombol Coba lagi.
- Tabel admin (TanStack Table) bisa diurutkan dan difilter, dan pilihan kolomnya diingat di `localStorage`.

---

## 8. Notifikasi

### 8.1 Web Push ke tim

| Event | Penerima | Contoh isi |
|---|---|---|
| Booking baru dari website | OWNER, ADMIN | Booking baru: AD 1234 XY, Sen 15 Des 09.00 |
| Estimasi direspons | OWNER, ADMIN, mekanik WO | AD 1234 XY: 2 dari 3 pekerjaan disetujui |
| Bukti bayar diunggah | OWNER, ADMIN | Bukti bayar N2612-0041 menunggu diperiksa |
| Pesanan toko baru | OWNER, ADMIN | Pesanan baru T2612-0012 |
| WO ditugaskan | mekanik terkait | AD 1234 XY ditugaskan ke kamu |
| WO masuk Cek akhir | ADMIN | AD 1234 XY siap dicek akhir |
| Ulasan baru | OWNER | Ulasan baru, rating 3 |
| Ringkasan pagi (cron) | OWNER, ADMIN | Hari ini: 6 booking, 4 pengingat servis, 3 part di bawah stok minimum |

- Isi push tidak memuat nomor HP, alamat, atau nominal, karena bisa terbaca di layar kunci.
- Setiap push juga masuk ke `Notification` (pusat notifikasi di dashboard). Kalau push gagal atau belum diizinkan, info tetap terlihat di sana.
- Di iPhone, Web Push hanya jalan kalau dashboard dipasang ke Layar Utama (PWA). Halaman pengaturan notifikasi menjelaskan langkahnya.

### 8.2 Template pesan WA (`lib/wa.ts`, teks di Setting, bisa diedit OWNER)

Variabel ditulis `{nama}`. Template tidak memakai emoji. Sapaan seperlunya, dan kalau dipakai, pakai "kamu" (bukan "Anda"; lihat T4). Saat disimpan, template divalidasi: variabel yang tidak dikenal ditolak.

| Key | Kapan | Teks awal |
|---|---|---|
| `booking_confirmed` | Admin mengonfirmasi booking | Halo {nama}, booking servis {plat} di GBK Garage sudah dikonfirmasi untuk {hari_tanggal} pukul {jam} WIB. Detail dan lokasi: {link}. Kalau perlu ganti jadwal, balas pesan ini. |
| `booking_reminder` | H-1 | Halo {nama}, mengingatkan jadwal servis {plat} besok, {hari_tanggal} pukul {jam} WIB. Detail: {link}. Kalau berhalangan, balas pesan ini supaya slotnya bisa diatur ulang. |
| `vehicle_received` | Check-in | Mobil {plat} sudah diterima. Progres servis, hasil pemeriksaan, dan estimasi biaya bisa dilihat di {link}. |
| `estimate_ready` | Estimasi dikirim | Hasil pemeriksaan {plat} sudah ada: {jumlah_item} pekerjaan disarankan, estimasi {total}. Cek fotonya dan pilih pekerjaan yang disetujui di {link}. Pekerjaan tambahan baru dikerjakan setelah disetujui. |
| `ready_for_pickup` | WO `READY` | Servis {plat} sudah selesai dan mobil bisa diambil. Tagihan {total}. Rincian nota dan cara bayar: {link}. Hari ini buka sampai {jam_tutup}. |
| `payment_received` | Pembayaran diterima | Pembayaran {nomor_nota} sebesar {jumlah} sudah diterima. Terima kasih. Nota: {link} |
| `payment_rejected` | Bukti bayar ditolak | Bukti bayar untuk {nomor} belum bisa diterima: {alasan}. Silakan unggah ulang di {link} atau balas pesan ini. |
| `order_shipped` | Pesanan dikirim | Pesanan {nomor_pesanan} sudah dikirim lewat {kurir}, nomor resi {resi}. Status pesanan: {link} |
| `order_ready_pickup` | Pesanan siap diambil | Pesanan {nomor_pesanan} sudah siap diambil di GBK Garage. Jam buka: {jam_buka}. Detail: {link} |
| `follow_up` | H+3 setelah diambil | Halo {nama}, bagaimana kondisi {plat} setelah servis tanggal {tanggal}? Kalau ada yang terasa kurang pas, balas pesan ini. Ulasan singkat juga bisa diisi di {link}. |
| `service_due` | Pengingat servis berkala | Halo {nama}, servis terakhir {plat} tanggal {tanggal_terakhir} di {odometer_terakhir} km. Servis berikutnya diperkirakan sekitar {perkiraan}. Pilih jadwal di {link_booking} atau balas pesan ini. |
| `declined_work` | 30 hari setelah ditolak | Halo {nama}, saat servis {tanggal} ada pekerjaan yang ditunda untuk {plat}: {daftar_pekerjaan}. Kalau ingin dijadwalkan, pilih waktu di {link_booking}. |
| `customer_card` | Diminta pelanggan/admin | Ini kartu pelanggan GBK Garage untuk {plat}. Riwayat servis dan poin bisa dilihat di {link}. Link ini khusus untuk kamu, jangan dibagikan. |

Pesan dari pelanggan ke bengkel (tombol di portal), misalnya: "Halo GBK Garage, saya sudah memesan {nomor_pesanan} dan mengunggah bukti bayar. {link}".

---

## 9. Tugas terjadwal (GitHub Actions)

Semua endpoint `/api/cron/*` wajib membawa header `x-cron-secret`, dibandingkan dengan `timingSafeEqual`. Setiap job idempoten: hasilnya dicatat di `CronRun (job, runDate)` dan setiap langkah memakai upsert dengan kunci unik.

| Workflow | Jadwal | Isi |
|---|---|---|
| `daily.yml` | 06.00 WIB (`0 23 * * *` UTC) | `POST /api/cron/daily`: (1) ubah pesanan lewat batas waktu menjadi `EXPIRED` dan lepas reservasinya; (2) buat antrean pengingat servis, tindak lanjut, dan pekerjaan tertunda; (3) siapkan daftar booking H-1; (4) cek part di bawah stok minimum; (5) hapus `RateLimit` dan `OngkirCache` kedaluwarsa, serta `Media` yang tidak dikonfirmasi lebih dari 24 jam (termasuk objeknya di bucket); (6) kirim push ringkasan pagi |
| `backup.yml` | 02.00 WIB (`0 19 * * *` UTC) | `pg_dump` → gzip → enkripsi dengan passphrase dari GitHub Secret → unggah ke bucket `backups/YYYY-MM-DD.sql.gz.enc`. Simpan 14 harian + 8 mingguan [asumsi]. Langkah restore ditulis di `docs/RESTORE.md` dan diuji di Fase 0 |

Catatan:
- Jadwal GitHub Actions bisa terlambat beberapa menit sampai lebih lama. Tidak ada logika yang bergantung pada ketepatan menit.
- Di repo publik, jadwal workflow dinonaktifkan GitHub setelah 60 hari tanpa aktivitas. Repo sebaiknya privat; menit Actions untuk repo privat terbatas, jadi job harus singkat.
- Backup di bucket yang sama dengan aplikasi melindungi dari kesalahan data, tetapi tidak dari masalah di akun Railway. Salinan kedua di luar Railway [T15].

---

## 10. Data dan keamanan

### 10.1 Autentikasi dan sesi

- Better Auth email + password. Pendaftaran publik dimatikan; OWNER membuat akun tim di Pengaturan, dan pengguna wajib mengganti kata sandi saat login pertama.
- Rate limit login memakai fitur bawaan Better Auth dengan penyimpanan di database, bukan memori.
- Akun yang dinonaktifkan langsung kehilangan semua sesi.

### 10.2 Endpoint publik

Endpoint publik: booking, checkout, unggah bukti bayar, ulasan, cek ongkir.
- Honeypot field dan waktu isi minimum 3 detik [asumsi].
- Rate limit per IP di tabel `RateLimit` (tidak boleh di memori).
- Validasi Zod di server untuk semua masukan.
- Respons error tidak membedakan "token salah" dan "token kedaluwarsa".

### 10.3 Foto dan file

1. Browser mengompres foto sebelum upload: varian `FULL` (sisi terpanjang 1600 px) dan `THUMB` (400 px), masing-masing ≤ 200 KB. Encoder WebP dipakai kalau browser mendukung `canvas.toBlob('image/webp')`. Kalau tidak (cek di Safari iOS), pakai JPEG dengan batas ukuran yang sama [catat di DECISIONS.md].
2. `POST /api/upload-sign` memeriksa izin/token, jenis (`image/webp`/`image/jpeg`), dan ukuran yang dideklarasikan. Lalu membuat baris `Media` (belum dikonfirmasi) dan presigned PUT dengan `Content-Type` dan `Content-Length` ikut ditandatangani.
3. Setelah upload, server action konfirmasi melakukan `HeadObject` untuk mengecek ukuran dan jenis sebenarnya, lalu menandai `confirmedAt`. Yang tidak cocok dihapus.
4. Foto ditampilkan lewat `/media/[...key]`, yang me-redirect ke presigned GET (berlaku 1 jam, header cache 50 menit). Foto bukti bayar, kuitansi, dan inspeksi hanya bisa diambil oleh yang berhak (cek sesi atau token). Foto produk dan konten bersifat publik.
5. `next/image` tidak dipakai untuk optimasi (`unoptimized`), karena gambar sudah berukuran tepat sejak dari browser dan optimasi di server memakan RAM.

Kemampuan bucket Railway (akses publik, egress, nama variabel environment) dicek saat Fase 0 dan dicatat di DECISIONS.md.

### 10.4 Audit dan privasi

- `audit()` mencatat semua mutasi: siapa, apa, kapan, dan diff ringkas. Field 🔒 ikut tercatat, tetapi audit log hanya bisa dibaca OWNER.
- Kebijakan privasi menjelaskan data yang dikumpulkan (nama, nomor HP, plat, alamat kirim, foto kendaraan), untuk apa, dan cara meminta penghapusan (lewat WA bengkel).
- Pelanggan bisa minta tidak dikirimi pengingat (`waOptOut`). OWNER bisa menganonimkan data pelanggan: nama dan nomor diganti, transaksi tetap ada untuk laporan.

### 10.5 Variabel environment (`.env.example`)

`DATABASE_URL`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `NEXT_PUBLIC_SITE_URL`, `S3_ENDPOINT`, `S3_REGION`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`, `CRON_SECRET`, `ONGKIR_API_KEY`, `ONGKIR_BASE_URL`, `SEED_OWNER_EMAIL`, `SEED_OWNER_PASSWORD`, `WA_DRY_RUN`. Khusus GitHub Secrets: `BACKUP_DATABASE_URL`, `BACKUP_PASSPHRASE`, kredensial bucket.

---

## 11. Design system

### 11.1 Konsep

**"Bengkel spesialis yang rapi dan terbuka soal harga."** Kanvas terang, tinta graphite, satu warna aksen, dan foto asli bengkel. Website publik terasa seperti bengkel langganan yang tertata, bukan template landing page. Dashboard tenang dan padat informasi, enak dipakai seharian, dengan angka di depan.

### 11.2 Warna

Warna merek menunggu logo GBK Garage [T3]. Sampai itu, aksen sementara memakai **biru petrol** `#0B5C8A`. Alasannya: aksen sengaja dipilih di luar hijau/kuning/merah, karena ketiga warna itu sudah dipakai untuk status inspeksi. Kalau warna merek ternyata merah atau oranye, status "Segera ditangani" diganti ke maroon dan semua status tetap memakai ikon + label.

**Terang (website dan dashboard):**

| Token | Nilai | Catatan |
|---|---|---|
| `bg` | `#F6F6F5` | latar aplikasi |
| `surface` | `#FFFFFF` | kartu, tabel, panel |
| `ink` | `#1F2328` | teks utama |
| `ink-muted` | `#5B616B` | teks sekunder |
| `hairline` | `#E3E4E6` | garis pemisah |
| `brand` | `#0B5C8A` | aksi utama; teks putih di atasnya ≈ 7:1 |
| `brand-hover` | `#094B71` | |
| `brand-subtle` | `#E7F0F6` | item aktif/terpilih |

**Gelap (dashboard saja):**

| Token | Nilai |
|---|---|
| `bg` | `#0F1113` |
| `surface` | `#171A1D` |
| `ink` | `#ECEDEE` |
| `ink-muted` | `#A1A7AF` |
| `hairline` | `#2A2E33` |
| `brand` | `#0B5C8A` untuk isian tombol; `#6CB4E0` untuk teks/ikon aksen |

**Semantik (selalu dengan ikon + label):**

| Makna | Terang | Dipakai untuk |
|---|---|---|
| `ok` | `#1F7A45` | Baik, Lunas, Terkonfirmasi |
| `attention` | `#9A6100` | Perlu perhatian, Menunggu |
| `urgent` | `#B42318` | Segera ditangani, Ditolak, Stok habis |
| `info` | `#2F5DA8` | Informasi netral |

Semua pasangan warna wajib lolos WCAG AA, di mode terang maupun gelap. Satu layar = satu tombol aksen utama.

### 11.3 Tipografi

- **Plus Jakarta Sans** lewat `next/font` (di-host saat build, tanpa request font saat runtime).
- **JetBrains Mono** hanya untuk plat, nomor dokumen, SKU, dan barcode.
- Semua angka di tabel dan nota memakai `tabular-nums` dan rata kanan.
- Skala: 12 / 13 / 14 / 16 / 20 / 28 / 36. Body dashboard 14 px, website 16 px.

### 11.4 Bentuk dan ruang

- Grid 4 px. Radius 6 px untuk kartu, 4 px untuk input dan tombol. Bentuk pill hanya untuk chip status.
- Garis hairline 1 px menggantikan bayangan. Bayangan hanya untuk popover, dialog, dan kartu yang sedang di-drag.
- Baris tabel 40 px. Header halaman berisi judul, subjudul abu, dan satu aksi utama di kanan.

### 11.5 Detail identitas

- **Chip plat** bergaya plat nomor Indonesia: latar putih, teks hitam mono, border hitam 1,5 px.
- **Chip status inspeksi:** titik warna + ikon (`check`, `alert-triangle`, `octagon-alert`, `minus`) + label.
- **Kartu WO** menampilkan waktu sejak status terakhir. Lewat batas wajar per status [asumsi], waktunya berubah menjadi warna `attention`.
- Foto inspeksi tampil dengan teks label item di atasnya, supaya pelanggan tahu foto apa yang dilihat.

### 11.6 Gerak

- 120–200 ms ease-out, tanpa efek pantul. Motion hanya untuk transisi panel, drag Kanban, dan munculnya toast.
- Hormati `prefers-reduced-motion`.

### 11.7 Microcopy

- Bahasa Indonesia ringkas dan aktif, tanpa tanda seru dan emoji. Minim sapaan; kalau perlu, pakai "kamu" (bukan "Anda") di website, portal, dan WA. Contoh: "Pesananmu sedang dikemas." Dashboard memakai bahasa operasional yang padat.
- Istilah tetap: **pelanggan** (bukan klien/customer), **nota** (bukan invoice), **bukti bayar**, **estimasi**, **perintah kerja/WO**, **pesanan** (untuk toko), **booking**.
- Status yang belum pasti tidak ditulis sebagai hasil. Setelah bukti bayar diunggah: "Bukti bayar terkirim. Status pembayaran berubah setelah diperiksa admin." Jangan tulis "Pembayaran berhasil".
- Error tidak menebak penyebab. Tulis "Data booking gagal dimuat." lalu tombol "Coba lagi", bukan "Periksa koneksi internetmu".

Contoh:

| Situasi | Teks |
|---|---|
| Booking hari ini kosong | Belum ada booking untuk hari ini. · [Buat booking] |
| Hasil filter kosong | Tidak ada pelanggan yang cocok dengan filter ini. · [Hapus filter] |
| Antrean verifikasi kosong | Tidak ada bukti bayar yang menunggu diperiksa. |
| Toast konfirmasi booking | Booking B2612-0007 dikonfirmasi. · [Kirim WA] |
| Slot penuh saat submit | Slot ini baru saja terisi. Pilih jam lain. |
| Stok kurang | Stok Kampas rem depan tinggal 1. Kurangi jumlah atau pilih part lain. |
| Ongkir gagal | Ongkir belum bisa dihitung otomatis. · [Tanya ongkir via WA] |
| Link portal tidak berlaku | Link ini sudah tidak berlaku. Minta link baru ke GBK Garage. · [Chat WhatsApp] |
| Persetujuan estimasi terkirim | Persetujuan terkirim. 3 pekerjaan akan dikerjakan; 1 pekerjaan ditunda. |
| Pesanan kedaluwarsa | Batas waktu pembayaran sudah lewat dan pesanan dibatalkan. Stok tidak lagi ditahan. · [Pesan lagi] |

### 11.8 Checklist anti-template (cek di setiap screenshot)

Dilarang:
- gradien ungu/biru, glassmorphism, glow, latar blob;
- emoji sebagai ikon, ilustrasi stok, foto stok mobil yang bukan Sirion;
- hero di tengah dengan tiga kartu fitur generik, bayangan di semua kartu, `rounded-2xl` di semua elemen;
- angka palsu di mode data asli, grafik dekoratif tanpa makna;
- lebih dari satu tombol aksen per layar;
- teks abu dengan kontras rendah, ikon dengan gaya campur, spasi tidak konsisten.

Wajib:
- satu fokus per layar;
- angka rata kanan dan tabular;
- state hover, fokus, dan disabled yang jelas;
- tampil rapi di 360 px tanpa scroll horizontal.

---

## 12. Seed dan data dummy

`pnpm db:seed` menghasilkan data yang bisa diulang (seeded):
- 3 akun: OWNER, ADMIN, MEKANIK (email & password dari `SEED_*` di `.env`; mekanik kedua tanpa akun login);
- 300 pelanggan, 360 kendaraan dengan generasi Sirion beragam. Plat kebanyakan AD, sisanya H, AB, B. Nomor HP hanya pola dummy `0812-0000-xxxx`;
- 12 bulan riwayat: booking (±15% tidak datang), WO lengkap dengan inspeksi, estimasi (sebagian ditolak), nota, dan pembayaran;
- 150 produk part Sirion umum (oli, filter, busi, kampas rem, aki, shock, bearing, lampu, wiper) dengan stok, harga modal, dan barcode dummy; 5 supplier; pembelian;
- 40 pesanan toko di berbagai status, pengeluaran bulanan, absensi, dan penggajian;
- konten website contoh yang ditandai jelas sebagai contoh.

Semua baris buatan seed memakai ID berawalan `smp_`, supaya bisa dihapus dengan tepat nanti. Di produksi, seed hanya jalan dengan flag eksplisit: `--sample` (prototipe, semua data contoh) atau `--owner-only` (akun OWNER saja).

### 12.1 Mode prototipe: data contoh dulu, data asli menyusul

Keputusan 13 Des 2026: aplikasi dibangun dulu sebagai prototipe dengan data contoh. Pertanyaan di bagian 16 tidak menahan pengerjaan. Data asli dimasukkan belakangan tanpa mengubah kode.

**Aturan:**
1. Semua data bisnis yang belum pasti disimpan di `Setting` dan tabel katalog, lalu diisi seed dari satu folder `prisma/seed/sample/`. Tidak ada jam buka, harga, rekening, atau nomor WA yang ditulis langsung di komponen. `config/site.ts` hanya fallback, dan fallback itu juga berlabel contoh.
2. Setiap kelompok nilai contoh tercatat di Setting `sample.flags` (mis. `schedule`, `catalog`, `brand`, `bank`, `waNumber`, `content`). Penanda kelompok itu hilang otomatis begitu nilainya disimpan dari Pengaturan.
3. Selama masih ada penanda:
   - dashboard menampilkan banner berisi daftar data yang masih contoh, dengan link ke Pengaturan;
   - halaman publik diberi `noindex` dan bar tipis "Situs masih uji coba. Harga dan jadwal belum final.";
   - selama rekening/QRIS masih contoh, instruksi bayar bertuliskan "CONTOH, jangan transfer" dan tombol salin rekening dimatikan;
   - selama nomor WA bengkel belum diisi, tombol WA di website dan portal nonaktif dengan keterangan "Nomor WhatsApp belum diatur".
4. `WA_DRY_RUN=true` (bawaan selama prototipe): tombol "Kirim WA" membuka pratinjau pesan dan tombol salin, tanpa membuka `wa.me`. Alasannya, nomor dummy bisa saja milik orang sungguhan.
5. **Pindah ke data asli:** isi Pengaturan dan katalog, jalankan `pnpm db:clear-sample` untuk menghapus semua baris `smp_` (pelanggan, transaksi, stok contoh), lalu set `WA_DRY_RUN=false`. Langkahnya ditulis sebagai checklist di `docs/GO-LIVE.md`.

**Nilai contoh untuk pertanyaan yang belum dijawab:**

| # | Nilai contoh |
|---|---|
| T1 | Sen–Sab 08.00–16.00, istirahat 12.00–13.00 (Jumat 11.30–13.00), Minggu tutup, slot 60 menit, kapasitas 2 mobil |
| T2 | Sekitar 12 jasa/paket contoh (mis. ganti oli + filter, servis berkala, tune up, servis rem, servis AC, kaki-kaki, kelistrikan, scan ECU) dengan harga contoh. Generasi (diganti D120, sesuai riset): "Sirion 2007–2011", "Sirion 2011–2017", "Sirion 2018–2022", "Sirion 2022–Sekarang" |
| T3 | Wordmark teks "GBK Garage" (Plus Jakarta Sans semibold) + ikon lucide `wrench`; warna biru petrol `#0B5C8A` |
| T5 | Tanpa API key: cek ongkir langsung ke fallback "Tanya ongkir via WA". Test memakai penyedia tiruan (mock) |
| T6 | Akun "Kas Tunai" + rekening "Bank Contoh 0000000000 a.n. GBK Garage"; gambar QRIS placeholder bertuliskan CONTOH |
| T7 | Tanpa PPN |
| T8 | Aturan poin di 6.8 |
| T9 | Komisi 10% dari jasa; mekanik tidak melihat nominalnya |
| T10 | Diskon ADMIN maksimal 10%; ADMIN tidak mencatat pengeluaran |
| T11 | Pembelian stok hanya OWNER |
| T12 | Teks garansi dan retur contoh (berlabel contoh); cetak A5 dan struk 80 mm |
| T13 | Blok abu-abu berlabel "Foto bengkel" sebagai pengganti foto (bukan foto stok); tanpa artikel |
| T14 | Hanya data seed; impor CSV diuji dengan file di `tests/fixtures/` |
| T15 | Backup hanya ke bucket |
| T16 | Domain bawaan Railway (`*.up.railway.app`) lewat `NEXT_PUBLIC_SITE_URL` |
| — | Nomor WA bengkel: kosong (tombol WA nonaktif, lihat aturan 3) |

---

## 13. Kinerja dan aksesibilitas

- **RAM 0,5 GB:** `output: 'standalone'`, tanpa Puppeteer, tanpa optimasi gambar di server, tanpa cache di memori. Query laporan memakai agregasi SQL, bukan memuat semua baris ke JS.
- **Polling hemat:** `GET /api/poll/[scope]` hanya mengembalikan versi (mis. `max(updatedAt)` + jumlah). Data lengkap diambil ulang hanya kalau versinya berubah. Polling berhenti saat tab tidak terlihat.
- **Cold start:** service dan DB bisa sedang tidur. Koneksi Prisma diberi `connect_timeout` yang cukup dan satu kali coba ulang. Halaman portal menampilkan skeleton, bukan layar kosong.
- **Anggaran:** JS awal halaman publik < 200 KB gzip; LCP < 2,5 detik di 4G saat server sudah bangun; Lighthouse halaman publik ≥ 90 (performa, aksesibilitas, SEO).
- **Aksesibilitas:** navigasi keyboard penuh di dashboard, fokus terlihat, ARIA dari Radix, kontras AA, target sentuh ≥ 44 px di mode mekanik dan portal.

---

## 14. Fase dan kriteria selesai

| Fase | Isi | Selesai bila |
|---|---|---|
| **F0 Fondasi** | Scaffold Next.js + TS strict + pnpm; lint/typecheck/test/build; token desain terang/gelap; komponen dasar (Button, Input, Select, Table, Badge, PlateChip, StatusChip, EmptyState, Skeleton, Dialog, Sheet, Toast, Kbd); Prisma skema inti (User/auth, Setting, AuditLog, RateLimit, Counter, Media, Customer, Vehicle); Better Auth + `requirePermission` + `audit()`; `lib/` money, phone, plate, wa, token, storage, date, labels + unit test; shell admin (sidebar, topbar, dark mode, kerangka command palette, pusat notifikasi); seed data contoh + `sample.flags` + banner mode prototipe (12.1); deploy Railway (web + postgres + bucket) di domain bawaan Railway; `backup.yml` + `docs/RESTORE.md` | Login 3 peran jalan di domain produksi; akses tanpa izin ditolak di server (unit + e2e); backup pertama tersimpan dan berhasil di-restore ke DB lokal; screenshot shell lolos 11.8 |
| **F1 Website + booking** | Halaman publik ISR (beranda, layanan, kontak, privasi) dari ContentBlock + katalog jasa; SEO; mesin slot + `/booking` + `/b/`; admin booking (hari/minggu, konfirmasi, jadwal ulang, batal, tidak datang); template WA + `wa.me` + `WaLog`; Web Push + PWA dashboard; `daily.yml` (daftar H-1, ringkasan pagi) | E2E: booking publik → push diterima → admin konfirmasi → link WA berisi teks dan link yang benar. Uji konkurensi slot lolos. Lighthouse publik ≥ 90 |
| **F2 Bengkel inti** | Katalog jasa, produk dasar (tanpa toko), check-in dari booking/walk-in, Kanban + polling, mode mekanik + QR kartu WO, pipeline upload foto, inspeksi digital, estimasi + persetujuan di `/s/`, lacak servis, reservasi part | E2E: check-in → inspeksi berfoto dari viewport HP → estimasi → pelanggan menyetujui sebagian di `/s/` → status WO dan reservasi stok benar. Respons API untuk ADMIN/MEKANIK tidak memuat field 🔒 |
| **F3 Nota & kasir** (bengkel siap operasional) | Nota dari WO, kasir, pembayaran tunai/transfer/QRIS, unggah & verifikasi bukti bayar, cetak nota A5 & 80 mm, komit stok, piutang, void, impor stok awal (CSV) [T14], `pnpm db:clear-sample` + `docs/GO-LIVE.md` (12.1) | E2E: WO `READY` → nota → bukti bayar dari `/s/` → verifikasi → `PAID` → WO `DONE`; stok dan `CashEntry` cocok dengan query uji independen |
| **F4 Toko & inventaris** | Toko publik, keranjang, checkout, cek ongkir + cache + fallback WA, `/o/`, proses & kirim pesanan, supplier, pembelian (harga modal rata-rata), opname dengan scan barcode, stok minimum | E2E: checkout → kedaluwarsa melepas stok; checkout → bukti bayar → verifikasi → kirim dengan resi. Unit test harga modal rata-rata dan "stok tidak boleh minus" lolos |
| **F5 Keuangan & analitik** | Akun kas, pengeluaran, transfer antar akun, laporan laba rugi/arus kas/piutang, ekspor CSV, dashboard analitik (operasional + keuangan), "Hari Ini" versi OWNER | Angka laporan cocok dengan query uji independen pada data seed; ADMIN tidak bisa membuka rute maupun API keuangan (e2e) |
| **F6 CRM, loyalti, ulasan** | Profil pelanggan lengkap, segmen, pengingat servis & tindak lanjut & pekerjaan tertunda (cron), kampanye `wa.me`, poin + `/k/`, ulasan `/r/` + moderasi + `/ulasan` | Cron dijalankan dua kali berturut-turut tanpa duplikat; e2e ulasan → moderasi → tampil di website setelah revalidate |
| **F7 SDM & penyempurnaan** | Absensi, kasbon, penggajian + slip, command palette lengkap, lembar shortcut, viewer audit log, uji 360 px di semua layar, README Bahasa Indonesia (menjalankan, deploy, restore) | Semua e2e hijau; checklist 11.8 lolos di semua layar; anggaran kinerja terpenuhi |

---

## 15. Di luar cakupan v1

- Payment gateway, VA, atau konfirmasi pembayaran otomatis.
- WhatsApp API atau pengiriman pesan otomatis.
- Akun login untuk pelanggan.
- Multi-cabang.
- Sinkronisasi ke marketplace (Tokopedia, Shopee, dsb.).
- PPN/e-Faktur (kecuali T7 mengubahnya).
- Aplikasi native; cukup PWA.
- Fitur AI generatif di dalam aplikasi.
- Artikel/blog, kecuali T13 memintanya.

---

## 16. Pertanyaan terbuka

Tidak ada yang menahan pengerjaan prototipe; sampai terjawab, berlaku nilai contoh di 12.1. ★ = wajib dijawab sebelum website dibuka untuk umum.

| # | Pertanyaan | Dipakai di |
|---|---|---|
| T1 ★ | Jam buka per hari, jam istirahat, jumlah lift/mekanik (kapasitas per slot), dan lama slot yang wajar | 6.2 |
| T2 ★ | Daftar jasa & paket servis beserta harga; daftar generasi Sirion yang dilayani (nama + rentang tahun; terjawab oleh riset, D120) | 5, 7.1, toko |
| T3 ★ | Logo dan warna GBK Garage: ada file vektor (SVG/AI/PDF)? Warna merek? | 11.2 |
| T4 ✓ | Sapaan ke pelanggan di website, portal & WA. **Dijawab 13 Des 2026: "kamu"**, bukan "Anda" | 8.2, 11.7 |
| T5 | Penyedia API ongkir yang mau dipakai, kurir yang dilayani, dan apakah ada opsi ambil di bengkel | 6.7 |
| T6 ★ | Rekening bank yang dipakai, dan QRIS statisnya masuk ke rekening mana | 6.6 |
| T7 | Bengkel sudah PKP (perlu PPN di nota) atau belum? | 6.6 |
| T8 | Poin loyalti dipakai di v1? Kalau ya, aturan dapat dan tukarnya | 6.8 |
| T9 | Mekanik dapat komisi? Berapa persen? Boleh melihat komisinya sendiri? | 3, 6.10 |
| T10 | Batas diskon untuk ADMIN. ADMIN boleh mencatat pengeluaran kas kecil dan melihat rekap kas harian untuk tutup kasir? | 3, 6.6 |
| T11 | Siapa yang memasukkan pembelian stok? Kalau ADMIN, ADMIN akan melihat harga modal | 3 |
| T12 | Kebijakan garansi servis/part dan retur toko; printer yang dipakai (A5, struk 58/80 mm, dot matrix) | 4.1, 7.6 |
| T13 | Ada foto bengkel, tim, dan galeri pekerjaan? Perlu artikel/tips di v1? | 7.1, 15 |
| T14 | Ada data lama (pelanggan, kendaraan, stok) yang perlu diimpor? Formatnya apa? | F3 |
| T15 | Perlu salinan backup kedua di luar Railway (mis. Google Drive)? | 9 |
| T16 ★ | Domain sudah dibeli? Nama persisnya? | F0 |

---

## 17. Definisi selesai (keseluruhan)

Tim GBK Garage bisa menjalankan satu hari kerja penuh tanpa buku catatan atau spreadsheet lain:
1. pelanggan booking dari HP dan langsung dapat link status;
2. admin mengonfirmasi dan mengirim WA dengan dua klik;
3. mekanik memeriksa mobil dari HP dan memotret temuan;
4. pelanggan melihat foto, menyetujui sebagian pekerjaan, dan memantau progres tanpa menelepon;
5. nota terbit, pelanggan membayar tunai/transfer/QRIS, dan bukti bayar diperiksa admin;
6. stok berkurang tepat sesuai part yang dipasang atau terjual;
7. pesanan toko online diproses sampai nomor resi terkirim;
8. OWNER melihat laba bulan ini dan pelanggan mana yang perlu diingatkan servis, dengan angka yang bisa dicek.
