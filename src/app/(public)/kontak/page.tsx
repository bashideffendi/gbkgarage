import type { Metadata } from "next";
import Link from "next/link";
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
      <LocationBlock site={site} waLink={waLink} headingId="kontak-judul" title="Kontak dan lokasi" headingAs="h1" />
      <div className="mt-12 grid gap-4 sm:grid-cols-3">
        <Card title="Mau servis?" body="Pilih jam yang masih kosong tanpa antre telepon." href="/booking" cta="Booking servis" />
        <Card title="Cari sparepart?" body="Part dikelompokkan per generasi Sirion. Bisa dikirim atau diambil." href="/toko" cta="Lihat sparepart" />
        <Card title="Cek harga" body="Daftar jasa dan paket servis beserta perkiraan waktunya." href="/layanan" cta="Lihat harga" />
      </div>
    </div>
  );
}

function Card({ title, body, href, cta }: { title: string; body: string; href: string; cta: string }) {
  return (
    <div className="rounded-md border bg-card p-5">
      <h2 className="font-semibold">{title}</h2>
      <p className="mt-1 text-sm text-muted-foreground">{body}</p>
      <Link href={href} className="mt-3 inline-block text-sm font-medium text-primary underline-offset-4 hover:underline">
        {cta}
      </Link>
    </div>
  );
}
