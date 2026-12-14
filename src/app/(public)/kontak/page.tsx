import type { Metadata } from "next";
import { JsonLd } from "@/components/public/json-ld";
import { waLinkFor } from "@/components/public/public-shell";
import { LocationBlock } from "@/components/public/sections";
import { siteConfig } from "@/config/site";
import { autoRepairJsonLd } from "@/lib/seo";
import { getPublicSiteState } from "@/modules/settings/queries";

export const revalidate = 300;

export async function generateMetadata(): Promise<Metadata> {
  const site = await getPublicSiteState();
  const city = site.business?.city ?? siteConfig.city;
  return {
    title: "Kontak dan lokasi",
    description: `Alamat, jam buka, dan WhatsApp GBK Garage, bengkel spesialis Daihatsu Sirion di ${city}.`,
    alternates: { canonical: "/kontak" },
    robots: site.isPrototype ? { index: false, follow: false } : undefined,
  };
}

export default async function ContactPage() {
  const site = await getPublicSiteState();
  const waLink = waLinkFor(site, "Halo GBK Garage, saya mau tanya. (Dari halaman Kontak)");
  return (
    <div className="mx-auto max-w-6xl px-4 pt-10 pb-20 sm:px-6 sm:pt-14">
      <JsonLd data={autoRepairJsonLd(site)} />
      <LocationBlock site={site} waLink={waLink} headingId="kontak-judul" title="Kontak & Lokasi" headingAs="h1" />
    </div>
  );
}

