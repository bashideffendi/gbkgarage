// Kredit foto produk contoh (Wikimedia Commons). Lisensi CC BY / CC BY-SA mewajibkan nama penulis,
// lisensi, sumber, dan keterangan perubahan. Semua foto dipotong persegi dan dikompres ke WebP.

export type PhotoCredit = { author: string | null; license: string; licenseUrl: string | null; sourceUrl: string };

const CC = {
  "CC BY 2.0": "https://creativecommons.org/licenses/by/2.0/",
  "CC BY 4.0": "https://creativecommons.org/licenses/by/4.0/",
  "CC BY-SA 3.0": "https://creativecommons.org/licenses/by-sa/3.0/",
  "CC BY-SA 4.0": "https://creativecommons.org/licenses/by-sa/4.0/",
} as const;

const PD = { license: "Domain publik", licenseUrl: null };
const commons = (file: string) => `https://commons.wikimedia.org/wiki/File:${file}`;
const cc = (license: keyof typeof CC) => ({ license, licenseUrl: CC[license] });

export const SAMPLE_PHOTO_CREDITS: Record<string, PhotoCredit> = {
  "/images/products/oli-mesin-0w20-1l.webp": { author: "Interiot", ...PD, sourceUrl: commons("Motor_oil.JPG") },
  "/images/products/filter-oli.webp": { author: "Harrikkamies", ...PD, sourceUrl: commons("Engine_oil_filter_cutaway.JPG") },
  "/images/products/filter-kabin-ac.webp": {
    author: "Qurren",
    ...cc("CC BY-SA 3.0"),
    sourceUrl: commons("Autobacs_Pro_Air_conditioner_filter_H-0001.jpg"),
  },
  "/images/products/busi-iridium.webp": { author: null, ...PD, sourceUrl: commons("Spark_plug.jpg") },
  "/images/products/kampas-rem-depan.webp": {
    author: "Knaaken",
    ...cc("CC BY-SA 4.0"),
    sourceUrl: commons("Ece-r90-nummer_bremsbelag.jpg"),
  },
  "/images/products/sepatu-rem-belakang.webp": { author: "Maly LOLek", ...cc("CC BY-SA 3.0"), sourceUrl: commons("Brake_shoes.jpg") },
  "/images/products/piringan-rem-depan.webp": {
    author: "Atharv Chandel",
    ...cc("CC BY 4.0"),
    sourceUrl: commons("Ventilated_2-Piece_Floating_Disc_Curved_Drilled_%26_Slotted_Brake_Rotor.jpg"),
  },
  "/images/products/aki-kering-12v-35ah.webp": {
    author: "Rombat France",
    ...cc("CC BY-SA 4.0"),
    sourceUrl: commons("Batterie_TUNDRA_EFB.jpg"),
  },
  "/images/products/bohlam-h4-60-55w.webp": {
    author: "MattiPaavola",
    ...cc("CC BY-SA 3.0"),
    sourceUrl: commons("H4_Philips_Premium_used.JPG"),
  },
  "/images/products/radiator-assy.webp": { author: null, ...PD, sourceUrl: commons("Automobile_radiator.jpg") },
  "/images/products/air-radiator-coolant-1l.webp": {
    author: "EvelynGiggles",
    ...cc("CC BY 2.0"),
    sourceUrl: commons("Antifreeze_in_the_radiator.jpg"),
  },
  "/images/products/karet-wiper-depan.webp": {
    author: "Jacek Rużyczka",
    ...cc("CC BY-SA 4.0"),
    sourceUrl: commons("Used_Michelin_8019_windshield_wiper_blade_tip.jpg"),
  },
};

export function photoCredit(imageUrl: string | null): PhotoCredit | null {
  return imageUrl ? (SAMPLE_PHOTO_CREDITS[imageUrl] ?? null) : null;
}
