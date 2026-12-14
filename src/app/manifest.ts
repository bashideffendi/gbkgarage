import type { MetadataRoute } from "next";

// PWA dashboard tim (dipasang ke Layar Utama supaya Web Push jalan di iPhone).
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Dashboard GBK Garage",
    short_name: "GBK Garage",
    description: "Dashboard tim GBK Garage Sirioners",
    start_url: "/admin",
    scope: "/",
    display: "standalone",
    background_color: "#f6f6f5",
    theme_color: "#f6f6f5",
    lang: "id",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
