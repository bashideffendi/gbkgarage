import { absoluteUrl, siteConfig } from "@/config/site";
import type { PublicSiteState } from "@/modules/settings/queries";
import type { StoreProductDetail } from "@/modules/catalog/store-queries";

// JSON-LD untuk SEO (SPEC 4.1): AutoRepair (bengkel) dan Product (halaman part).

const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] as const;

export function autoRepairJsonLd(site: PublicSiteState): Record<string, unknown> {
  const b = site.business;
  const data: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "AutoRepair",
    name: b?.fullName ?? siteConfig.fullName,
    description: siteConfig.description,
    url: absoluteUrl("/"),
    image: absoluteUrl("/images/sirion.webp"),
    priceRange: "Rp",
    paymentAccepted: "Cash, Bank transfer, QRIS",
    areaServed: b?.city ?? siteConfig.city,
    address: {
      "@type": "PostalAddress",
      streetAddress: b?.address,
      addressLocality: b?.city ?? siteConfig.city,
      addressRegion: "Jawa Tengah",
      addressCountry: "ID",
    },
  };
  if (b?.waNumber) data.telephone = `+${b.waNumber}`;
  if (b?.mapsUrl) data.hasMap = b.mapsUrl;
  if (site.schedule) {
    data.openingHoursSpecification = site.schedule.days.flatMap((d, i) =>
      d.open && d.close ? [{ "@type": "OpeningHoursSpecification", dayOfWeek: DAY_NAMES[i], opens: d.open, closes: d.close }] : [],
    );
  }
  return data;
}

const AVAILABILITY: Record<StoreProductDetail["stock"], string> = {
  IN_STOCK: "https://schema.org/InStock",
  LOW: "https://schema.org/LimitedAvailability",
  OUT: "https://schema.org/OutOfStock",
};

export function productJsonLd(product: StoreProductDetail): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    sku: product.sku,
    description: product.description ?? `${product.name} untuk Daihatsu Sirion.`,
    category: product.categoryName,
    ...(product.imageUrl ? { image: absoluteUrl(product.imageUrl) } : {}),
    offers: {
      "@type": "Offer",
      price: product.price,
      priceCurrency: "IDR",
      availability: AVAILABILITY[product.stock],
      url: absoluteUrl(`/toko/p/${product.slug}`),
    },
  };
}

/** Serialisasi aman untuk <script type="application/ld+json"> (cegah `</script>` di data). */
export function jsonLdString(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}
