-- Data riset Sirion (D120) dan penulisan Title Case untuk nama (D112). Hanya mengubah data; skema tetap.
-- Idempoten dan tidak menimpa suntingan pemilik: setiap baris contoh hanya diubah kalau namanya masih sama
-- dengan nama contoh lama.

-- 1. Generasi: daftar generasi kini tetap di kode (src/config/sirion.ts), bukan di Pengaturan, jadi Setting
--    lamanya dihapus. Sirion 2015–2017 (facelift tampilan) digabung ke 2011–2017, dan Sirion 2022 ke atas
--    (D-CVT) dipisah dari 2018–2022.
DELETE FROM "setting" WHERE "key" = 'vehicle.generations';

UPDATE "vehicle" SET "generation" = 'SIRION-11', "updatedAt" = NOW() WHERE "generation" = 'SIRION-15';
-- Facelift D-CVT diluncurkan 2 Juni 2022, jadi Sirion tahun 2022 bisa model lama atau baru: hanya 2023 ke atas
-- yang pasti D-CVT. Mobil tahun 2022 tetap di 2018–2022 dan dicek mekanik saat datang.
UPDATE "vehicle" SET "generation" = 'SIRION-22', "updatedAt" = NOW() WHERE "generation" = 'SIRION-18' AND "year" >= 2023;
-- Sirion 2022 ke atas hanya dijual dengan D-CVT; mobil contoh yang tercatat manual dikoreksi.
UPDATE "vehicle" SET "transmission" = 'AT', "updatedAt" = NOW()
WHERE "generation" = 'SIRION-22' AND "transmission" = 'MT' AND "id" LIKE 'smp_veh_%';

-- 2. Kategori produk contoh: Title Case.
UPDATE "product_category" SET "name" = 'Oli dan Cairan' WHERE "slug" = 'oli-dan-cairan' AND "name" = 'Oli dan cairan';
UPDATE "product_category" SET "name" = 'Kelistrikan dan Lampu' WHERE "slug" = 'kelistrikan' AND "name" = 'Kelistrikan dan lampu';
UPDATE "product_category" SET "name" = 'Pendingin Mesin' WHERE "slug" = 'pendingin' AND "name" = 'Pendingin mesin';
UPDATE "product_category" SET "name" = 'Bodi dan Kaca' WHERE "slug" = 'bodi' AND "name" = 'Bodi dan kaca';

-- 3. Produk contoh: nama Title Case, kode part, kecocokan generasi, dan deskripsi dari riset.
UPDATE "product" SET "name" = 'Oli Mesin 0W-20 Full Sintetis, 1 Liter', "description" = 'Untuk mesin 1NR-VE (Sirion 2018 ke atas). Cocokkan kekentalannya dengan buku manual mobilmu sebelum membeli.', "compatibleGenerations" = ARRAY['SIRION-18', 'SIRION-22']::text[], "updatedAt" = NOW() WHERE "sku" = 'OLI-0W20-1L' AND "name" = 'Oli mesin 0W-20, 1 liter';
UPDATE "product" SET "name" = 'Air Radiator (Coolant) Siap Pakai, 1 Liter', "updatedAt" = NOW() WHERE "sku" = 'CAI-COOL-1L' AND "name" = 'Air radiator (coolant) siap pakai, 1 liter';
UPDATE "product" SET "name" = 'Filter Oli 15601-BZ010', "description" = 'Kode part Daihatsu 15601-BZ010 untuk Sirion semua generasi. Sama dengan filter oli Xenia, Avanza, Terios, Ayla, dan Sigra. Diganti setiap ganti oli mesin.', "compatibleGenerations" = '{}'::text[], "updatedAt" = NOW() WHERE "sku" = 'FLT-OLI-01' AND "name" = 'Filter oli';
UPDATE "product" SET "name" = 'Filter Kabin AC', "description" = 'Untuk Sirion 2018 ke atas. Menyaring debu dari udara yang masuk ke kabin; dicek setiap servis berkala dan diganti lebih cepat kalau AC mulai berbau.', "compatibleGenerations" = ARRAY['SIRION-18', 'SIRION-22']::text[], "updatedAt" = NOW() WHERE "sku" = 'FLT-AC-01' AND "name" = 'Filter kabin AC';
UPDATE "product" SET "name" = 'Kampas Rem Depan, 1 Set', "description" = 'Satu set untuk dua roda depan Sirion 2018 ke atas (kode Daihatsu D04465-BZ153). Sirion 2007–2017 memakai kampas berbeda. Pemasangan di bengkel termasuk pengecekan piringan rem.', "compatibleGenerations" = ARRAY['SIRION-18', 'SIRION-22']::text[], "updatedAt" = NOW() WHERE "sku" = 'REM-KMP-DPN' AND "name" = 'Kampas rem depan, 1 set';
UPDATE "product" SET "name" = 'Sepatu Rem Belakang (Tromol), 1 Set', "updatedAt" = NOW() WHERE "sku" = 'REM-SPT-BLK' AND "name" = 'Sepatu rem belakang (tromol), 1 set';
UPDATE "product" SET "name" = 'Piringan Rem Depan', "compatibleGenerations" = ARRAY['SIRION-18', 'SIRION-22']::text[], "updatedAt" = NOW() WHERE "sku" = 'REM-PRG-DPN' AND "name" = 'Piringan rem depan';
UPDATE "product" SET "name" = 'Busi Iridium Denso SC16HR11', "description" = 'Busi standar mesin 1NR-VE (kode 90919-01275), sama dengan Avanza dan Xenia bermesin 1NR-VE. Satu mesin butuh 4 busi; dijual per buah.', "compatibleGenerations" = ARRAY['SIRION-18', 'SIRION-22']::text[], "updatedAt" = NOW() WHERE "sku" = 'LST-BUSI-IR' AND "name" = 'Busi iridium';
UPDATE "product" SET "name" = 'Aki NS40ZL 12V 35Ah', "description" = 'Ukuran aki standar Sirion semua generasi (NS40ZL, setara 36B20L). Pemasangan di bengkel termasuk cek sistem pengisian.', "updatedAt" = NOW() WHERE "sku" = 'LST-AKI-35' AND "name" = 'Aki kering 12V 35Ah';
UPDATE "product" SET "name" = 'Bohlam Lampu Utama H4 60/55W', "description" = 'Bohlam halogen lampu utama untuk Sirion sebelum 2018; Sirion 2018 ke atas sudah memakai lampu LED. Cocokkan soket dengan bohlam lama sebelum membeli.', "updatedAt" = NOW() WHERE "sku" = 'LST-H4-6055' AND "name" = 'Bohlam lampu utama H4 60/55W';
UPDATE "product" SET "name" = 'Radiator Assy', "compatibleGenerations" = ARRAY['SIRION-11']::text[], "updatedAt" = NOW() WHERE "sku" = 'PDN-RAD-01' AND "name" = 'Radiator assy';
UPDATE "product" SET "name" = 'Karet Wiper Depan, 1 Pasang', "updatedAt" = NOW() WHERE "sku" = 'BDI-WPR-DPN' AND "name" = 'Karet wiper depan, 1 pasang';

-- Produk lain (buatan pemilik): kode lama dipetakan ke kelompok baru. Part 2018–2022 dianggap juga cocok
-- untuk 2022 ke atas karena mesinnya sama (1NR-VE); pemilik bisa menyunting di Katalog.
UPDATE "product"
SET "compatibleGenerations" = ARRAY(
      SELECT DISTINCT g FROM unnest(
        array_replace("compatibleGenerations", 'SIRION-15', 'SIRION-11')
        || CASE WHEN 'SIRION-18' = ANY("compatibleGenerations") THEN ARRAY['SIRION-22'] ELSE ARRAY[]::text[] END
      ) AS g ORDER BY g
    ),
    "updatedAt" = NOW()
WHERE 'SIRION-15' = ANY("compatibleGenerations")
   OR ('SIRION-18' = ANY("compatibleGenerations") AND NOT ('SIRION-22' = ANY("compatibleGenerations")));

-- 4. Jasa contoh: nama dan kategori Title Case, deskripsi dari riset.
UPDATE "service_item" SET "name" = 'Ganti Oli Mesin + Filter Oli', "description" = 'Oli mesin, filter oli, dan pengecekan level cairan. Mesin K3-VE (Sirion 2007–2017) butuh sekitar 3,1 liter oli bila filter ikut diganti. Harga tergantung merek oli.', "updatedAt" = NOW() WHERE "slug" = 'ganti-oli-filter' AND "name" = 'Ganti oli mesin + filter oli';
UPDATE "service_item" SET "name" = 'Servis Berkala', "description" = 'Anjuran Daihatsu: setiap 10.000 km atau 6 bulan, mana yang lebih dulu. Ganti oli dan filter oli, bersihkan filter udara, cek rem, aki, lampu, dan kaki-kaki.', "updatedAt" = NOW() WHERE "slug" = 'servis-berkala' AND "name" = 'Servis berkala';
UPDATE "service_item" SET "name" = 'Tune Up', "updatedAt" = NOW() WHERE "slug" = 'tune-up' AND "name" = 'Tune up';
UPDATE "service_item" SET "name" = 'Ganti Kopling', "updatedAt" = NOW() WHERE "slug" = 'ganti-kopling' AND "name" = 'Ganti kopling';
UPDATE "service_item" SET "name" = 'Kuras Oli Matic dan CVT', "description" = 'Untuk Sirion otomatis 4 percepatan (2007–2022) dan D-CVT (2022 ke atas). D-CVT wajib memakai oli CVT, bukan ATF; Daihatsu menjadwalkan penggantiannya tiap 80.000 km atau 4 tahun.', "updatedAt" = NOW() WHERE "slug" = 'kuras-oli-matic' AND "name" = 'Kuras oli transmisi matic';
UPDATE "service_item" SET "name" = 'Servis Rem', "updatedAt" = NOW() WHERE "slug" = 'servis-rem' AND "name" = 'Servis rem';
UPDATE "service_item" SET "name" = 'Kuras Minyak Rem', "updatedAt" = NOW() WHERE "slug" = 'kuras-minyak-rem' AND "name" = 'Kuras minyak rem';
UPDATE "service_item" SET "name" = 'Pemeriksaan Kaki-Kaki', "description" = 'Cari sumber bunyi dan oblak di shock, tie rod, ball joint, dan bearing roda. Bunyi gluduk di kaki depan Sirion 2007–2017 paling sering berasal dari karet support shockbreaker.', "updatedAt" = NOW() WHERE "slug" = 'cek-kaki-kaki' AND "name" = 'Pemeriksaan kaki-kaki';
UPDATE "service_item" SET "name" = 'Pemeriksaan Kelistrikan', "updatedAt" = NOW() WHERE "slug" = 'cek-kelistrikan' AND "name" = 'Pemeriksaan kelistrikan';
UPDATE "service_item" SET "name" = 'Pasang Aki Baru', "updatedAt" = NOW() WHERE "slug" = 'ganti-aki' AND "name" = 'Pasang aki baru';
UPDATE "service_item" SET "category" = 'Perawatan Berkala', "updatedAt" = NOW() WHERE "category" = 'Perawatan berkala';
UPDATE "service_item" SET "category" = 'Rem dan Kaki-Kaki', "updatedAt" = NOW() WHERE "category" = 'Rem dan kaki-kaki';
UPDATE "service_item" SET "category" = 'AC dan Kelistrikan', "updatedAt" = NOW() WHERE "category" = 'AC dan kelistrikan';

-- Jasa baru dari riset: bunyi gluduk kaki depan (karet support shock). Hanya di database yang sudah berisi
-- jasa contoh, supaya database baru tetap mengikuti seed.
INSERT INTO "service_item" ("id", "name", "slug", "category", "kind", "price", "priceIsFrom", "durationMin", "description", "showOnWebsite", "active", "sortOrder", "createdAt", "updatedAt")
SELECT 'smp_svc_ganti-support-shock', 'Ganti Karet Support Shock Depan', 'ganti-support-shock', 'Rem dan Kaki-Kaki', 'SERVICE'::"ServiceKind", 250000, true, 90,
       'Penyebab paling umum bunyi gluduk di kaki depan Sirion 2007–2017 saat melewati polisi tidur atau jalan rusak. Harga tergantung merek part.', true, true, 95, NOW(), NOW()
WHERE EXISTS (SELECT 1 FROM "service_item" WHERE "id" = 'smp_svc_cek-kaki-kaki')
  AND NOT EXISTS (SELECT 1 FROM "service_item" WHERE "slug" = 'ganti-support-shock');
