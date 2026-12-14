export type LegalSection = { title: string; body: string[] };

// Teks awal halaman /privasi dan /ketentuan (DECISIONS D38). Bagian bertanda `// [asumsi]` wajib dikonfirmasi pemilik (SPEC T12).

export const LEGAL_UPDATED = "14 Desember 2026";

export const PRIVACY_SECTIONS: LegalSection[] = [
  {
    title: "Data yang kami simpan",
    body: [
      "Saat kamu booking, belanja, atau servis, kami menyimpan nama, nomor WhatsApp, data kendaraan (plat, generasi, tahun, odometer), keluhan, riwayat servis, foto hasil pemeriksaan, nota, dan bukti bayar yang kamu unggah.",
      "Untuk pesanan yang dikirim, kami juga menyimpan alamat pengiriman.",
    ],
  },
  {
    title: "Untuk apa data dipakai",
    body: [
      "Data dipakai untuk menjadwalkan dan mengerjakan servis, mengirim estimasi dan nota, memproses pesanan sparepart, serta mengingatkan jadwal servis berikutnya lewat WhatsApp.",
      "Kami tidak menjual atau membagikan data kamu ke pihak lain, kecuali alamat dan nomor HP ke jasa ekspedisi untuk pesanan yang dikirim.",
    ],
  },
  {
    title: "Link pribadi",
    body: [
      "Halaman status servis, estimasi, nota, dan pesanan dibuka lewat link khusus yang sulit ditebak. Jangan bagikan link itu ke orang lain. Kalau link terlanjur tersebar, hubungi kami supaya link diganti.",
      "Data tidak pernah dibuka hanya dengan plat atau nomor HP.",
    ],
  },
  {
    title: "Ulasan",
    body: ["Ulasan hanya tampil di website kalau kamu mengizinkan. Nama ditampilkan singkat, misalnya “Budi S.”."],
  },
  {
    title: "Penyimpanan dan keamanan",
    body: [
      "Data disimpan di server dengan akses terbatas untuk tim bengkel sesuai perannya. Setiap perubahan data dicatat.",
      "Website ini tidak memakai cookie iklan atau pelacak pihak ketiga. Keranjang belanja disimpan di browser kamu sendiri.",
    ],
  },
  {
    title: "Hak kamu",
    body: ["Kamu bisa meminta salinan, perbaikan, atau penghapusan data lewat WhatsApp bengkel. Data nota tetap kami simpan sesuai kewajiban pencatatan usaha."],
  },
];

export const TERMS_SECTIONS: LegalSection[] = [
  {
    title: "Booking servis",
    body: [
      "Booking dari website menunggu konfirmasi tim. Kamu akan dihubungi lewat WhatsApp.",
      "Booking bisa dibatalkan sendiri dari link booking paling lambat pukul 18.00 sehari sebelum jadwal. Setelah itu, kabari kami lewat WhatsApp.",
    ],
  },
  {
    title: "Pemeriksaan dan estimasi",
    body: [
      "Pekerjaan tambahan di luar yang kamu pesan hanya dikerjakan setelah kamu menyetujui estimasinya. Harga bertanda “mulai” bisa bertambah sesuai kondisi mobil dan selalu dikonfirmasi lebih dulu.",
    ],
  },
  // [asumsi] T12: masa garansi jasa.
  {
    title: "Garansi servis",
    body: [
      "Jasa servis bergaransi 7 hari atau 1.000 km sejak mobil diambil, mana yang lebih dulu, untuk keluhan yang sama dengan pekerjaan yang dilakukan.",
      "Garansi part mengikuti ketentuan pabrikan atau distributor. Garansi tidak berlaku untuk kerusakan karena pemakaian tidak wajar, kecelakaan, atau perbaikan di tempat lain.",
    ],
  },
  {
    title: "Pembayaran",
    body: [
      "Pembayaran tunai di bengkel, transfer bank, atau QRIS. Setelah transfer atau QRIS, unggah bukti bayar di link nota atau pesanan. Pembayaran dianggap lunas setelah diperiksa tim.",
    ],
  },
  {
    title: "Pesanan sparepart",
    body: [
      "Pesanan yang belum dibayar dalam 24 jam dibatalkan otomatis dan stoknya dilepas.",
      "Ongkos kirim dikonfirmasi tim sebelum kamu membayar. Pesanan juga bisa diambil di bengkel tanpa ongkir.",
    ],
  },
  // [asumsi] T12: aturan retur toko.
  {
    title: "Retur part",
    body: [
      "Part bisa ditukar dalam 3 hari sejak diterima kalau salah kirim, cacat, atau tidak cocok dengan generasi yang tertulis, selama belum dipasang dan kemasannya utuh. Hubungi kami lewat WhatsApp dengan foto part dan nomor pesanan.",
      "Part kelistrikan yang sudah dipasang tidak bisa ditukar, kecuali cacat produksi.",
    ],
  },
];
