-- Isi profil bengkel asli (dari Google Business Profile) di database yang masih memakai alamat contoh.
-- Idempoten: hanya mengubah baris yang alamatnya masih "Alamat contoh"; nilai yang sudah diubah owner tidak disentuh.
UPDATE "setting"
SET "value" = "value" || jsonb_build_object(
      'address', 'Perumahan Griya Batas Kota, Jl. Dukuh No. 8, RT 03/RW 12, Makamhaji',
      'city', 'Kartasura, Sukoharjo 57161',
      'mapsUrl', 'https://maps.app.goo.gl/71eNYp4RgA6BxH8dA',
      'waNumber', COALESCE(NULLIF("value"->>'waNumber', ''), '6281351686832')
    ),
    "updatedAt" = NOW()
WHERE "key" = 'business.profile'
  AND "value"->>'address' = 'Alamat contoh';

-- Nomor WhatsApp sudah asli: hapus tanda "masih contoh" untuk nomor WA.
UPDATE "setting"
SET "value" = COALESCE((SELECT jsonb_agg(f) FROM jsonb_array_elements("value") AS f WHERE f <> '"waNumber"'::jsonb), '[]'::jsonb),
    "updatedAt" = NOW()
WHERE "key" = 'sample.flags'
  AND "value" @> '["waNumber"]'::jsonb;
