import { ArrowRightIcon, CalendarCheckIcon } from "lucide-react";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { waLinkFor } from "@/components/public/public-shell";
import { ServicePreview } from "@/components/public/service-preview";
import { ProductGrid } from "@/components/public/store/store-browser";
import { JsonLd } from "@/components/public/json-ld";
import { ReviewCard, Stars } from "@/components/public/reviews";
import { LocationBlock, SectionHeading } from "@/components/public/sections";
import { Button } from "@/components/ui/button";
import { StatusChip } from "@/components/ui/status-chip";
import { siteConfig } from "@/config/site";
import { autoRepairJsonLd } from "@/lib/seo";
import { listPublishedReviews } from "@/modules/crm/portal";
import { filterProducts, shortGenerationLabel } from "@/modules/catalog/compat";
import { listStoreCatalog, type StoreProduct } from "@/modules/catalog/store-queries";
import { getPublicSiteState } from "@/modules/settings/queries";
import { openingHoursRows } from "@/modules/settings/schedule-format";

// Halaman publik: ISR 5 menit. Di Railway, build memakai fallback (DB tidak terjangkau saat build), lalu diperbarui
// di runtime. Setelah Setting, katalog jasa, atau produk diubah dari admin, panggil revalidatePath("/").
export const revalidate = 300;

const WA_MESSAGE = "Halo GBK Garage, saya mau tanya servis Sirion. (Dari halaman Beranda)";

// Alur servis sesuai prinsip SPEC bagian 0: pelanggan selalu tahu dan memutuskan.
const STEPS = [
  { title: "Booking", body: "Pilih jam yang kosong dan tulis keluhan mobilmu." },
  { title: "Inspeksi Berfoto", body: "Setiap temuan difoto dan bisa kamu lihat dari HP." },
  { title: "Kamu yang Memutuskan", body: "Pekerjaan tambahan baru dikerjakan setelah kamu setujui." },
];

export async function generateMetadata(): Promise<Metadata> {
  const { isPrototype } = await getPublicSiteState();
  return {
    title: { absolute: `${siteConfig.fullName} · Bengkel Daihatsu Sirion Kartasura` },
    description: siteConfig.description,
    robots: isPrototype ? { index: false, follow: false } : undefined,
  };
}

/** Satu produk per kategori dulu supaya etalase beranda beragam, lalu sisanya. Yang habis tidak dipajang. */
function pickFeatured(products: StoreProduct[], count: number) {
  const available = products.filter((p) => p.stock !== "OUT");
  const seen = new Set<string>();
  const first = available.filter((p) => (seen.has(p.categorySlug) ? false : (seen.add(p.categorySlug), true)));
  return [...first, ...available.filter((p) => !first.includes(p))].slice(0, count);
}

export default async function HomePage() {
  const [site, catalog, reviews] = await Promise.all([getPublicSiteState(), listStoreCatalog(), listPublishedReviews(12)]);
  const { business, schedule, generations, sampleFlags } = site;
  const city = business?.city ?? siteConfig.city;
  const waLink = waLinkFor(site, WA_MESSAGE);
  const hours = schedule ? openingHoursRows(schedule) : [];
  const mainHours = hours.find((row) => row.value !== "Tutup");
  const gens = generations.map((g) => ({ code: g.code, label: g.label }));
  const featured = pickFeatured(catalog.products, 4);

  return (
    <>
      <JsonLd data={autoRepairJsonLd(site)} />
      {/* Layar pertama: bengkel apa, di mana, dan langkah berikutnya (SPEC 7.1). */}
      <section aria-labelledby="judul" className="relative overflow-hidden border-b bg-card">
        <div className="mx-auto grid max-w-6xl grid-cols-1 items-center gap-10 px-4 pt-14 pb-12 sm:px-6 sm:pt-20 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:gap-6 lg:pt-28 lg:pb-24">
          <div>
            <p className="text-[13px] font-medium tracking-wide text-muted-foreground">{city}</p>
            <h1 id="judul" className="mt-4 text-[40px] leading-[1.02] font-semibold tracking-[-0.035em] text-balance sm:text-[52px] lg:text-[64px]">
              Spesialis Daihatsu Sirion.
            </h1>
            <p className="mt-5 max-w-md text-[17px] leading-relaxed text-pretty text-muted-foreground">
              Servis, perbaikan, dan sparepart untuk semua generasi Sirion. Transparan dari inspeksi sampai bayar.
            </p>
            <div className="mt-9 flex flex-wrap gap-3">
              <Button asChild size="lg" className="h-12 px-6 text-[15px]">
                <Link href="/booking">
                  <CalendarCheckIcon aria-hidden /> Booking Servis
                </Link>
              </Button>
              <Button asChild size="lg" variant="ghost" className="h-12 px-4 text-[15px]">
                <Link href="/toko">
                  Belanja Sparepart <ArrowRightIcon aria-hidden />
                </Link>
              </Button>
            </div>
            <dl className="mt-12 flex flex-wrap gap-x-10 gap-y-4 text-sm">
              {reviews.average !== null ? (
                <div>
                  <dt className="text-[12px] text-muted-foreground">Rating Pelanggan</dt>
                  <dd className="mt-1 flex items-center gap-2 font-semibold tabular">
                    {reviews.average.toLocaleString("id-ID", { minimumFractionDigits: 1 })}
                    <Stars rating={Math.round(reviews.average)} />
                  </dd>
                </div>
              ) : null}
              {mainHours ? (
                <div>
                  <dt className="text-[12px] text-muted-foreground">{mainHours.label}</dt>
                  <dd className="mt-1 font-semibold tabular">{mainHours.value}</dd>
                </div>
              ) : null}
              <div>
                <dt className="text-[12px] text-muted-foreground">Pembayaran</dt>
                <dd className="mt-1 font-semibold">Tunai · Transfer · QRIS</dd>
              </div>
            </dl>
          </div>
          <div className="relative">
            <div aria-hidden className="absolute inset-x-[6%] bottom-[10%] h-[30%] rounded-[50%] bg-foreground/[0.06] blur-2xl" />
            <Image
              src="/images/sirion.webp"
              alt="Daihatsu Sirion putih, tampak depan samping"
              width={900}
              height={500}
              priority
              unoptimized
              className="relative h-auto w-full mix-blend-multiply dark:mix-blend-normal"
            />
          </div>
        </div>
      </section>

      {gens.length > 0 ? (
        <section aria-labelledby="pilih-generasi" className="border-b">
          <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <h2 id="pilih-generasi" className="text-[20px] font-semibold tracking-[-0.02em] sm:text-[24px]">
                Sparepart per Generasi
              </h2>
              <Link href="/toko" className="text-sm font-medium text-primary underline-offset-4 hover:underline">
                Semua Sparepart
              </Link>
            </div>
            <ul className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
              {generations.map((g) => {
                const count = filterProducts(catalog.products, null, g.code).length;
                return (
                  <li key={g.code}>
                    <Link
                      href={`/toko?generasi=${g.code}`}
                      className="group flex h-full flex-col rounded-md border bg-card p-4 transition-colors outline-none hover:border-foreground/30 focus-visible:ring-3 focus-visible:ring-ring/50 sm:p-5"
                    >
                      <span className="text-[13px] text-muted-foreground">Sirion</span>
                      <span className="mt-0.5 text-[20px] font-semibold tracking-[-0.02em] tabular sm:text-[24px]">
                        {shortGenerationLabel(g.label)}
                      </span>
                      <span className="mt-6 flex items-center gap-1 text-[13px] font-medium text-primary">
                        {count > 0 ? `${count} part cocok` : "Lihat part"}
                        <ArrowRightIcon className="size-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden />
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        </section>
      ) : null}

      <section id="cara-kerja" aria-labelledby="cara-kerja-judul" className="scroll-mt-16 bg-foreground text-background">
        <div className="mx-auto grid max-w-6xl grid-cols-1 gap-12 px-4 py-16 sm:px-6 sm:py-24 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.95fr)] lg:items-center lg:gap-16">
          <div>
            <p className="text-[13px] font-medium text-background/60">Cara Kerja</p>
            <h2 id="cara-kerja-judul" className="mt-3 text-[28px] leading-tight font-semibold tracking-[-0.025em] text-balance sm:text-[40px]">
              Tidak ada pekerjaan tanpa persetujuanmu.
            </h2>
            <ol className="mt-10 space-y-7">
              {STEPS.map((step, index) => (
                <li key={step.title} className="grid grid-cols-[2.5rem_minmax(0,1fr)] gap-x-3">
                  <span className="grid size-8 place-items-center rounded-md border border-background/20 text-[13px] font-semibold tabular">
                    {index + 1}
                  </span>
                  <div>
                    <h3 className="font-semibold">{step.title}</h3>
                    <p className="mt-1 text-sm leading-relaxed text-pretty text-background/65">{step.body}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
          <ServicePreview captionClassName="text-background/60" />
        </div>
      </section>

      {featured.length > 0 ? (
        <section aria-labelledby="sparepart-judul" className="border-b bg-card">
          <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-24">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <SectionHeading
                id="sparepart-judul"
                title="Sparepart Pilihan"
                description="Cocok per generasi. Dikirim atau ambil di bengkel."
              >
                {sampleFlags.includes("catalog") ? (
                  <StatusChip tone="attention" className="mt-4">
                    Produk dan harga masih contoh
                  </StatusChip>
                ) : null}
              </SectionHeading>
              <Button asChild variant="outline">
                <Link href="/toko">
                  Lihat Semua Sparepart <ArrowRightIcon aria-hidden />
                </Link>
              </Button>
            </div>
            <div className="mt-10">
              <ProductGrid products={featured} generations={gens} />
            </div>
          </div>
        </section>
      ) : null}

      {/* Ulasan terpilih: hanya yang berkomentar, tiga terbaru. */}
      {reviews.items.some((r) => r.comment) ? (
        <section aria-labelledby="ulasan-judul" className="border-b">
          <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-24">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <SectionHeading id="ulasan-judul" title="Kata Pelanggan" />
              {reviews.average !== null ? (
                <Link href="/ulasan" className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
                  <Stars rating={Math.round(reviews.average)} />
                  <span className="tabular">
                    {reviews.average.toLocaleString("id-ID", { minimumFractionDigits: 1 })} dari {reviews.count.toLocaleString("id-ID")} ulasan
                  </span>
                </Link>
              ) : null}
            </div>
            <ul className="mt-8 grid gap-4 md:grid-cols-3">
              {reviews.items
                .filter((r) => r.comment)
                .slice(0, 3)
                .map((r) => (
                  <li key={r.id}>
                    <ReviewCard review={r} />
                  </li>
                ))}
            </ul>
            <Button asChild variant="outline" className="mt-6">
              <Link href="/ulasan">
                Semua Ulasan <ArrowRightIcon aria-hidden />
              </Link>
            </Button>
          </div>
        </section>
      ) : null}

      <section id="lokasi" aria-labelledby="lokasi-judul" className="scroll-mt-16 bg-card">
        <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-24">
          <LocationBlock site={site} waLink={waLink} headingId="lokasi-judul" />
        </div>
      </section>
    </>
  );
}
