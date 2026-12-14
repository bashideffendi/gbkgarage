import type { MetadataRoute } from "next";
import { absoluteUrl } from "@/config/site";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      // Dashboard, portal bertoken, dan alur transaksi tidak untuk mesin pencari.
      disallow: ["/admin", "/api/", "/masuk", "/b/", "/s/", "/o/", "/k/", "/r/", "/keranjang", "/checkout"],
    },
    sitemap: absoluteUrl("/sitemap.xml"),
  };
}
