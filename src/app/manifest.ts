import type { MetadataRoute } from "next";

// PWA dashboard tim (dipasang ke Layar Utama supaya Web Push jalan di iPhone).
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Dashboard GBK Garage",
    short_name: "GBK Garage",
    description: "Dashboard tim GBK Garage Sirioners",
    id: "/admin",
    start_url: "/admin",
    scope: "/",
    display: "standalone",
    background_color: "#f5f4f2",
    theme_color: "#1a1717",
    lang: "id",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    // Tekan lama ikon aplikasi di Android untuk langsung ke halaman ini.
    shortcuts: [
      { name: "Booking", url: "/admin/booking", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "Papan Bengkel", short_name: "Bengkel", url: "/admin/bengkel", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "Mode Mekanik", short_name: "Mekanik", url: "/admin/mekanik", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
    ],
  };
}
