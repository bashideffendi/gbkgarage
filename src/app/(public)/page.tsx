import { ArrowRightIcon, ArrowUpRightIcon, ChevronDownIcon, StarIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { waLinkFor } from "@/components/public/public-shell";
import { ServicePreview } from "@/components/public/service-preview";
import { ProductGrid } from "@/components/public/store/store-browser";
import { JsonLd } from "@/components/public/json-ld";
import { ReviewCard, Stars } from "@/components/public/reviews";
import { LocationBlock } from "@/components/public/sections";
import { Button } from "@/components/ui/button";
import { StatusChip } from "@/components/ui/status-chip";
import { siteConfig } from "@/config/site";
import { COMMON_ISSUES, GENERATION_FACTS, SIRION_FAQ } from "@/config/sirion";
import { autoRepairJsonLd, faqJsonLd } from "@/lib/seo";
import { listPublishedReviews } from "@/modules/crm/portal";
import { filterProducts, shortGenerationLabel } from "@/modules/catalog/compat";
import { listStoreCatalog, type StoreProduct } from "@/modules/catalog/store-queries";
import { getPublicSiteState } from "@/modules/settings/queries";
import { openingHoursRows } from "@/modules/settings/schedule-format";

// Halaman publik: ISR 5 menit. Di Railway, build memakai fallback (DB tidak terjangkau saat build), lalu diperbarui
// di runtime. Setelah Setting, katalog jasa, atau produk diubah dari admin, panggil revalidatePath("/").
export const revalidate = 300;

const WA_MESSAGE = "Halo GBK Garage, saya mau tanya servis Sirion. (Dari halaman Beranda)";

const SECTION_CONTAINER = "mx-auto w-full max-w-6xl px-4 py-14 sm:px-6 sm:py-20 lg:py-24";
const SECTION_TITLE = "text-[28px] leading-tight font-semibold tracking-[-0.035em] sm:text-[32px]";
const SECTION_LEAD = "mt-2 max-w-2xl text-[15px] leading-relaxed text-pretty text-muted-foreground";
const SECTION_LINK = "inline-flex min-h-11 items-center gap-2 rounded-sm text-sm font-semibold underline decoration-border underline-offset-4 hover:decoration-current focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-foreground";

const heroImage = (
  // eslint-disable-next-line @next/next/no-img-element -- Foto hero dilayani langsung sebagai WebP (D110).
  <img
    src="/images/hero-bengkel.webp"
    alt="Ilustrasi Daihatsu Sirion putih di ruang servis bengkel"
    width={1536}
    height={1024}
    fetchPriority="high"
    decoding="async"
    className="size-full object-cover object-[50%_40%] md:object-[65%_55%]"
  />
);

// Alur servis sesuai prinsip SPEC bagian 0: pelanggan selalu tahu dan memutuskan.
const STEPS = [
  { title: "Booking", body: "Pilih jadwal melalui website atau WhatsApp." },
  { title: "Pengecekan", body: "Mekanik memeriksa kendaraan dan mengirimkan hasilnya beserta foto." },
  { title: "Perbaikan", body: "Pengerjaan dimulai setelah estimasi biaya disetujui." },
];

export async function generateMetadata(): Promise<Metadata> {
  const { isPrototype } = await getPublicSiteState();
  return {
    title: { absolute: `${siteConfig.fullName} · Bengkel Spesialis Sirion Solo Raya` },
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
  const { schedule, generations, sampleFlags } = site;
  const waLink = waLinkFor(site, WA_MESSAGE);
  const hours = schedule ? openingHoursRows(schedule) : [];
  const mainHours = hours.find((row) => row.value !== "Tutup");
  const gens = generations.map((g) => ({ code: g.code, label: g.label }));
  const featured = pickFeatured(catalog.products, 4);
  const featuredReviews = reviews.items.filter((review) => review.comment).slice(0, 3);
  const rating = reviews.average?.toLocaleString("id-ID", { minimumFractionDigits: 1 });

  return (
    <>
      <JsonLd data={autoRepairJsonLd(site)} />
      <JsonLd data={faqJsonLd(SIRION_FAQ)} />
      <section
        aria-labelledby="judul"
        className="relative isolate flex flex-col bg-foreground text-white md:min-h-[calc(100svh-4rem)]"
      >
        <div className="relative isolate flex min-h-[calc(100svh-4rem)] flex-1 md:static md:isolation-auto md:min-h-0">
          {/* Versi potret menjaga Sirion tetap utuh di HP. Ganti dengan foto asli bengkel saat tersedia (D116). */}
          <picture className="pointer-events-none absolute inset-0 -z-20">
            <source media="(max-width: 767px)" srcSet="/images/hero-bengkel-hp.webp" width={900} height={1350} />
            {heroImage}
          </picture>
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 -z-10 bg-[linear-gradient(to_top,#141212,rgba(20,18,18,.91)_25%,rgba(20,18,18,.64)_46%,transparent_64%)] md:bg-[linear-gradient(90deg,rgba(20,18,18,.94),rgba(20,18,18,.83)_27%,rgba(20,18,18,.55)_53%,transparent_76%),linear-gradient(0deg,rgba(20,18,18,.92),transparent_42%)]"
          />
          <div className="mx-auto flex w-full max-w-6xl items-end px-4 pt-56 pb-24 sm:px-6 sm:pb-14 md:items-center md:py-20">
            <div>
              <h1
                id="judul"
                className="text-[clamp(2.125rem,9vw,3.5rem)] leading-[1.04] font-bold tracking-[-0.05em] md:text-[clamp(3.25rem,5.6vw,4.75rem)]"
              >
                Bengkel Spesialis <br />
                Sirion Solo Raya
              </h1>
              <p className="mt-4 max-w-[26rem] text-[15px] leading-relaxed text-pretty text-white/90 sm:text-base">
                Servis berkala, perbaikan, dan sparepart untuk Sirion 2007 hingga model terbaru.
              </p>
              <div className="mt-6 flex flex-wrap gap-2.5 sm:mt-8 sm:gap-3">
                <Button
                  asChild
                  size="lg"
                  className="h-12 gap-2.5 px-4 font-semibold hover:bg-[#ab0e27] focus-visible:border-white focus-visible:ring-white sm:px-5"
                >
                  <Link href="/booking">
                    Booking Servis <ArrowRightIcon aria-hidden />
                  </Link>
                </Button>
                <Button
                  asChild
                  size="lg"
                  variant="outline"
                  className="h-12 border-white/50 bg-transparent px-4 font-semibold text-white hover:border-white hover:bg-white hover:text-foreground focus-visible:border-white focus-visible:ring-white sm:px-5"
                >
                  <Link href="/toko">Belanja Sparepart</Link>
                </Button>
              </div>
            </div>
          </div>
        </div>
        {/* Fakta singkat: lokasi selalu ada; rating dan jam buka hanya kalau datanya ada. */}
        <div className="bg-foreground md:bg-transparent">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <dl className="flex flex-wrap gap-x-8 gap-y-4 border-t border-white/25 py-5 text-sm sm:gap-x-12 md:py-6">
              <div>
                <dt className="text-xs text-white/75">Lokasi</dt>
                <dd className="mt-1 font-semibold">{site.business?.city ?? siteConfig.city}</dd>
              </div>
              {rating ? (
                <div>
                  <dt className="text-xs text-white/75">Rating Pelanggan</dt>
                  <dd className="mt-1 flex items-center gap-1.5 font-semibold tabular">
                    <StarIcon className="size-3.5 fill-current" aria-hidden />
                    {rating} dari 5
                  </dd>
                </div>
              ) : null}
              {mainHours ? (
                <div>
                  <dt className="text-xs text-white/75">{mainHours.label}</dt>
                  <dd className="mt-1 font-semibold tabular">{mainHours.value}</dd>
                </div>
              ) : null}
            </dl>
          </div>
        </div>
      </section>

      {gens.length > 0 ? (
        <section aria-labelledby="pilih-generasi" className="border-b bg-background">
          <div className={SECTION_CONTAINER}>
            <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-1">
              <div>
                <h2 id="pilih-generasi" className={SECTION_TITLE}>Sirion per Generasi</h2>
                <p className={SECTION_LEAD}>Setiap generasi memakai part dan jadwal perawatan yang berbeda.</p>
              </div>
              <Link href="/toko" className={SECTION_LINK}>
                Semua Sparepart <ArrowRightIcon className="size-4" aria-hidden />
              </Link>
            </div>
            <ul className="mt-6 grid gap-px overflow-hidden rounded-md border bg-border sm:mt-8 sm:grid-cols-2 lg:grid-cols-4">
              {generations.map((generation) => {
                const count = filterProducts(catalog.products, null, generation.code).length;
                const facts = GENERATION_FACTS[generation.code];
                return (
                  <li key={generation.code} className="flex min-w-0 flex-col bg-card p-5 sm:p-6">
                    <span className="text-xs font-medium text-muted-foreground">Sirion</span>
                    <h3 className="mt-1 text-[22px] font-semibold tracking-tight tabular">{shortGenerationLabel(generation.label)}</h3>
                    {facts ? (
                      <dl className="mt-4 grid gap-3 text-[13px] leading-snug">
                        <div>
                          <dt className="text-xs text-muted-foreground">Mesin</dt>
                          <dd className="mt-0.5">{facts.engine}</dd>
                        </div>
                        <div>
                          <dt className="text-xs text-muted-foreground">Transmisi</dt>
                          <dd className="mt-0.5">{facts.transmission}</dd>
                        </div>
                        <div>
                          <dt className="text-xs text-muted-foreground">Ciri</dt>
                          <dd className="mt-0.5 text-pretty">{facts.looks}</dd>
                        </div>
                      </dl>
                    ) : null}
                    <Link
                      href={`/toko?generasi=${generation.code}`}
                      className="group mt-5 inline-flex min-h-11 items-center justify-between gap-2 border-t pt-4 text-[13px] font-semibold focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-foreground sm:mt-auto"
                    >
                      {count > 0 ? `${count} Part Cocok` : "Lihat Part"}
                      <ArrowRightIcon className="size-4 shrink-0 transition-transform motion-safe:group-hover:translate-x-0.5" aria-hidden />
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        </section>
      ) : null}

      <section aria-labelledby="masalah-judul" className="border-b bg-card">
        <div className={SECTION_CONTAINER}>
          <h2 id="masalah-judul" className={SECTION_TITLE}>Keluhan Umum Sirion</h2>
          <ul className="mt-6 grid gap-px overflow-hidden rounded-md border bg-border sm:mt-8 md:grid-cols-2">
            {COMMON_ISSUES.map((issue) => (
              <li key={issue.title} className="flex min-w-0 flex-col bg-background p-5 sm:p-6">
                <span className="text-xs font-medium text-muted-foreground">{issue.applies}</span>
                <h3 className="mt-1 text-lg font-semibold tracking-tight">{issue.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-pretty text-muted-foreground">{issue.body}</p>
                {issue.link ? (
                  <a
                    href={issue.link.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`${SECTION_LINK} mt-2 self-start`}
                  >
                    {issue.link.label} <ArrowUpRightIcon className="size-4" aria-hidden />
                    <span className="sr-only">(situs resmi Daihatsu, tab baru)</span>
                  </a>
                ) : null}
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section id="cara-kerja" aria-labelledby="cara-kerja-judul" className="scroll-mt-16 border-b bg-card">
        <div className={`${SECTION_CONTAINER} grid gap-8 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] lg:items-center lg:gap-16`}>
          <div>
            <h2 id="cara-kerja-judul" className={SECTION_TITLE}>Alur Servis</h2>
            <ol className="mt-6 grid border-y divide-y sm:mt-8">
              {STEPS.map((step, index) => (
                <li key={step.title} className="grid grid-cols-[2rem_minmax(0,1fr)] gap-x-3 py-4 sm:gap-x-4 sm:py-5">
                  <span aria-hidden className="pt-0.5 text-[13px] font-semibold text-muted-foreground tabular">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <div>
                    <h3 className="font-semibold">{step.title}</h3>
                    <p className="mt-1 text-sm leading-relaxed text-pretty text-muted-foreground">{step.body}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
          <ServicePreview />
        </div>
      </section>

      {featured.length > 0 ? (
        <section aria-labelledby="sparepart-judul" className="border-b bg-background">
          <div className={SECTION_CONTAINER}>
            <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
              <h2 id="sparepart-judul" className={SECTION_TITLE}>Sparepart Pilihan</h2>
              <Link href="/toko" className={SECTION_LINK}>
                Lihat Semua Sparepart <ArrowRightIcon className="size-4" aria-hidden />
              </Link>
            </div>
            {sampleFlags.includes("catalog") ? (
              <StatusChip tone="attention" className="mt-3">
                Produk dan harga masih contoh
              </StatusChip>
            ) : null}
            <div className="mt-6 sm:mt-8">
              <ProductGrid products={featured} generations={gens} />
            </div>
          </div>
        </section>
      ) : null}

      {featuredReviews.length > 0 ? (
        <section aria-labelledby="ulasan-judul" className="border-b bg-card">
          <div className={SECTION_CONTAINER}>
            <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
              <h2 id="ulasan-judul" className={SECTION_TITLE}>Ulasan Pelanggan</h2>
              <Link href="/ulasan" className={SECTION_LINK}>
                Semua Ulasan <ArrowRightIcon className="size-4" aria-hidden />
              </Link>
            </div>
            {reviews.average !== null ? (
              <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
                <Stars rating={Math.round(reviews.average)} />
                <span className="tabular">{rating} dari {reviews.count.toLocaleString("id-ID")} ulasan</span>
              </p>
            ) : null}
            <ul className="mt-6 grid gap-3 md:grid-cols-3 md:gap-4">
              {featuredReviews.map((review) => (
                <li key={review.id}>
                  <ReviewCard review={review} />
                </li>
              ))}
            </ul>
          </div>
        </section>
      ) : null}

      <section id="tanya-jawab" aria-labelledby="faq-judul" className="scroll-mt-16 border-b bg-background">
        <div className={`${SECTION_CONTAINER} grid gap-6 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] lg:gap-16`}>
          <div>
            <h2 id="faq-judul" className={SECTION_TITLE}>Tanya Jawab Seputar Sirion</h2>
            {waLink ? (
              <p className={SECTION_LEAD}>
                Pertanyaan lain?{" "}
                <a href={waLink} className="font-medium text-foreground underline decoration-border underline-offset-4 hover:decoration-current">
                  Tanya lewat WhatsApp
                </a>
              </p>
            ) : null}
          </div>
          <div className="border-y divide-y">
            {SIRION_FAQ.map((item) => (
              <details key={item.question} className="group">
                <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-4 py-4 font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground [&::-webkit-details-marker]:hidden">
                  {item.question}
                  <ChevronDownIcon className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" aria-hidden />
                </summary>
                <p className="pb-5 text-sm leading-relaxed text-pretty text-muted-foreground">{item.answer}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      <section id="lokasi" aria-labelledby="lokasi-judul" className="scroll-mt-16 bg-muted">
        <div className={SECTION_CONTAINER}>
          <LocationBlock site={site} waLink={waLink} headingId="lokasi-judul" />
        </div>
      </section>
    </>
  );
}
