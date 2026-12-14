import { ArrowRightIcon, CalendarCheckIcon, ClockIcon, MapPinIcon } from "lucide-react";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { waLinkFor } from "@/components/public/public-shell";
import { ServicePreview } from "@/components/public/service-preview";
import { ProductGrid } from "@/components/public/store/store-browser";
import { WaButton } from "@/components/public/wa-button";
import { Button } from "@/components/ui/button";
import { PlateChip } from "@/components/ui/plate-chip";
import { StatusChip } from "@/components/ui/status-chip";
import { siteConfig } from "@/config/site";
import { formatDuration } from "@/lib/date";
import { formatRupiah } from "@/lib/money";
import { cn } from "@/lib/utils";
import { filterProducts, shortGenerationLabel } from "@/modules/catalog/compat";
import { groupByCategory, listWebsiteServices, type WebsiteService } from "@/modules/catalog/queries";
import { listStoreCatalog, type StoreProduct } from "@/modules/catalog/store-queries";
import { getPublicSiteState } from "@/modules/settings/queries";
import { breakRows, openingHoursRows } from "@/modules/settings/schedule-format";

// Halaman publik: ISR 5 menit. Di Railway, build memakai fallback (DB tidak terjangkau saat build), lalu diperbarui
// di runtime. Setelah Setting, katalog jasa, atau produk diubah dari admin, panggil revalidatePath("/").
export const revalidate = 300;

const WA_MESSAGE = "Halo GBK Garage, saya mau tanya servis Sirion. (Dari halaman Beranda)";

// Alur servis sesuai prinsip SPEC bagian 0: pelanggan selalu tahu dan memutuskan.
const STEPS = [
  { title: "Booking jam servis", body: "Pilih layanan dan jam yang masih tersedia, lalu tulis keluhan mobilmu." },
  {
    title: "Inspeksi berfoto",
    body: "Mekanik memotret setiap temuan dan memberi status baik, perlu perhatian, atau segera ditangani.",
  },
  {
    title: "Kamu yang memutuskan",
    body: "Estimasi tambahan dikirim lewat link. Setujui semua atau sebagian. Tidak ada pekerjaan tambahan tanpa persetujuanmu.",
  },
  { title: "Lacak lalu bayar", body: "Pantau tahap servis dari HP. Bayar tunai di bengkel, atau transfer/QRIS dari link yang sama." },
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
  const [site, services, catalog] = await Promise.all([getPublicSiteState(), listWebsiteServices(), listStoreCatalog()]);
  const { business, schedule, generations, sampleFlags } = site;
  const city = business?.city ?? siteConfig.city;
  const waLink = waLinkFor(site, WA_MESSAGE);
  const hours = schedule ? openingHoursRows(schedule) : [];
  const breaks = schedule ? breakRows(schedule) : [];
  const mainHours = hours.find((row) => row.value !== "Tutup");
  const gens = generations.map((g) => ({ code: g.code, label: g.label }));
  const featured = pickFeatured(catalog.products, 4);

  return (
    <>
      {/* Layar pertama: bengkel apa, di mana, dan langkah berikutnya (SPEC 7.1). */}
      <section aria-labelledby="judul" className="overflow-hidden border-b bg-card">
        <div className="mx-auto grid max-w-6xl grid-cols-1 items-center gap-12 px-4 pt-10 pb-14 sm:px-6 sm:pt-16 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] lg:gap-8 lg:pt-20 lg:pb-24">
          <div>
            <p className="flex items-center gap-2 text-[13px] font-medium text-primary">
              <span aria-hidden className="h-px w-6 bg-primary" />
              {city}
            </p>
            <h1
              id="judul"
              className="mt-5 text-[34px] leading-[1.06] font-semibold tracking-[-0.03em] text-balance sm:text-[44px] lg:text-[52px]"
            >
              Bengkel spesialis <span className="text-primary">Daihatsu Sirion</span>
            </h1>
            <p className="mt-5 max-w-lg text-[17px] leading-relaxed text-pretty text-muted-foreground">
              Servis, perbaikan, dan sparepart untuk Sirion semua generasi. Setiap temuan difoto dan bisa kamu lihat dari HP,
              dan pekerjaan tambahan baru dikerjakan setelah kamu setujui.
            </p>

            <div className="mt-8 flex flex-wrap gap-3">
              <Button asChild size="lg" className="h-12 px-5 text-[15px]">
                <Link href="/booking">
                  <CalendarCheckIcon aria-hidden /> Booking servis
                </Link>
              </Button>
              <Button asChild size="lg" variant="outline" className="h-12 px-5 text-[15px]">
                <Link href="/toko">
                  Belanja sparepart <ArrowRightIcon aria-hidden />
                </Link>
              </Button>
            </div>
            <p className="mt-4 text-[13px] text-muted-foreground">
              Pilih jam yang masih kosong, tanpa antre telepon.{" "}
              <a href="#layanan" className="font-medium text-foreground underline underline-offset-4">
                Cek harga servis
              </a>
            </p>

            <dl className="mt-10 grid grid-cols-2 gap-x-6 gap-y-4 border-t pt-6 text-sm sm:grid-cols-3">
              {mainHours ? (
                <div>
                  <dt className="text-[13px] text-muted-foreground">Jam buka</dt>
                  <dd className="mt-1 font-medium">
                    {mainHours.label}
                    <span className="block text-muted-foreground tabular">{mainHours.value}</span>
                  </dd>
                </div>
              ) : null}
              <div>
                <dt className="text-[13px] text-muted-foreground">Pembayaran</dt>
                <dd className="mt-1 font-medium">Tunai, transfer, QRIS</dd>
              </div>
              {gens.length > 0 ? (
                <div>
                  <dt className="text-[13px] text-muted-foreground">Generasi</dt>
                  <dd className="mt-1 font-medium tabular">
                    {gens.length} generasi, sejak {generations[0]?.fromYear}
                  </dd>
                </div>
              ) : null}
            </dl>
          </div>

          <HeroVisual />
        </div>
      </section>

      {gens.length > 0 ? (
        <section aria-labelledby="pilih-generasi" className="border-b">
          <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <h2 id="pilih-generasi" className="text-[20px] font-semibold tracking-[-0.01em] sm:text-[24px]">
                  Pilih generasi Sirion kamu
                </h2>
                <p className="mt-1.5 text-muted-foreground">Langsung lihat sparepart yang cocok untuk mobilmu.</p>
              </div>
              <Link href="/toko" className="text-sm font-medium text-primary underline-offset-4 hover:underline">
                Semua sparepart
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
            <p className="text-[13px] font-medium text-background/60">Cara kerja</p>
            <h2 id="cara-kerja-judul" className="mt-3 text-[24px] leading-tight font-semibold tracking-[-0.02em] text-balance sm:text-[32px]">
              Kamu tahu kondisi mobil sebelum pekerjaan dimulai
            </h2>
            <ol className="mt-10 space-y-7">
              {STEPS.map((step, index) => (
                <li key={step.title} className="grid grid-cols-[2.5rem_minmax(0,1fr)] gap-x-3">
                  <span className="grid size-8 place-items-center rounded-md border border-background/20 text-[13px] font-semibold tabular">
                    {index + 1}
                  </span>
                  <div>
                    <h3 className="font-semibold">{step.title}</h3>
                    <p className="mt-1 text-sm leading-relaxed text-pretty text-background/70">{step.body}</p>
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
                title="Sparepart Sirion"
                description="Setiap part diberi keterangan generasi yang cocok. Kirim ke alamatmu atau ambil di bengkel."
              >
                {sampleFlags.includes("catalog") ? (
                  <StatusChip tone="attention" className="mt-4">
                    Produk dan harga masih contoh
                  </StatusChip>
                ) : null}
              </SectionHeading>
              <Button asChild variant="outline">
                <Link href="/toko">
                  Lihat semua sparepart <ArrowRightIcon aria-hidden />
                </Link>
              </Button>
            </div>
            <div className="mt-10">
              <ProductGrid products={featured} generations={gens} />
            </div>
          </div>
        </section>
      ) : null}

      {services.length > 0 ? (
        <section id="layanan" aria-labelledby="layanan-judul" className="scroll-mt-16 border-b">
          <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-24">
            <SectionHeading
              id="layanan-judul"
              title="Layanan dan harga"
              description="Harga bertanda “mulai” bisa bertambah sesuai kondisi mobil. Biaya tambahan selalu dikonfirmasi ke kamu sebelum dikerjakan."
            >
              {sampleFlags.includes("catalog") ? (
                <StatusChip tone="attention" className="mt-4">
                  Harga di bawah masih contoh
                </StatusChip>
              ) : null}
            </SectionHeading>
            <div className="mt-10 gap-6 lg:columns-2 [&>*]:mb-6 [&>*]:break-inside-avoid">
              {groupByCategory(services).map((group) => (
                <ServiceGroup key={group.category} category={group.category} items={group.items} />
              ))}
            </div>
            <Button asChild variant="outline" className="mt-4">
              <Link href="/booking">
                Pilih layanan dan jam servis <ArrowRightIcon aria-hidden />
              </Link>
            </Button>
          </div>
        </section>
      ) : null}

      <section id="lokasi" aria-labelledby="lokasi-judul" className="scroll-mt-16 bg-card">
        <div className="mx-auto grid max-w-6xl grid-cols-1 gap-10 px-4 py-16 sm:px-6 sm:py-24 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-16">
          <div>
            <SectionHeading id="lokasi-judul" title="Lokasi dan jam buka" />
            <address className="mt-5 flex items-start gap-2 text-muted-foreground not-italic">
              <MapPinIcon className="mt-1 size-4 shrink-0" aria-hidden />
              <span>
                {business?.address ?? city}
                {business?.address ? (
                  <>
                    <br />
                    {city}
                  </>
                ) : null}
              </span>
            </address>
            <div className="mt-8 flex flex-wrap gap-3">
              <WaButton href={waLink} className="h-11 px-4 text-[15px]" />
              {business?.mapsUrl ? (
                <Button asChild size="lg" variant="outline" className="h-11 px-4 text-[15px]">
                  <a href={business.mapsUrl} target="_blank" rel="noopener noreferrer">
                    Buka di Google Maps
                  </a>
                </Button>
              ) : null}
            </div>
            {!waLink ? <p className="mt-3 text-[13px] text-muted-foreground">Nomor WhatsApp belum diatur.</p> : null}
          </div>

          {hours.length > 0 ? (
            <div className="rounded-md border">
              <p className="flex items-center gap-2 border-b px-4 py-3 text-sm font-semibold">
                <ClockIcon className="size-4 text-muted-foreground" aria-hidden /> Jam buka
              </p>
              <dl className="divide-y text-sm">
                {hours.map((row) => (
                  <div key={row.label} className="flex justify-between gap-4 px-4 py-3">
                    <dt className="text-muted-foreground">{row.label}</dt>
                    <dd className={cn("font-medium tabular", row.value === "Tutup" && "text-muted-foreground")}>{row.value}</dd>
                  </div>
                ))}
              </dl>
              {breaks.length > 0 ? (
                <div className="border-t bg-background/60 px-4 py-3 text-[13px] text-muted-foreground">
                  <p className="font-medium text-foreground">Istirahat</p>
                  <dl className="mt-1 space-y-0.5">
                    {breaks.map((row) => (
                      <div key={row.label} className="flex justify-between gap-4">
                        <dt>{row.label}</dt>
                        <dd className="tabular">{row.value}</dd>
                      </div>
                    ))}
                  </dl>
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
      </section>
    </>
  );
}

/** Foto Sirion + dua kartu contoh tampilan lacak servis. */
function HeroVisual() {
  return (
    <figure className="relative mx-auto w-full max-w-[620px] sm:pb-6">
      <div aria-hidden className="absolute inset-x-[8%] bottom-[16%] h-[38%] rounded-[50%] bg-muted/70 blur-[1px] sm:bottom-[13%]" />
      <Image
        src="/images/sirion.webp"
        alt="Daihatsu Sirion putih, tampak depan samping"
        width={900}
        height={500}
        priority
        unoptimized
        className="relative h-auto w-full"
      />

      <div className="absolute top-0 right-0 hidden rounded-md border bg-card px-3 py-2.5 shadow-[0_12px_32px_-16px_rgba(31,35,40,0.35)] sm:top-2 sm:block">
        <p className="text-[11px] font-medium text-muted-foreground">Hasil inspeksi</p>
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          <StatusChip tone="ok">12 baik</StatusChip>
          <StatusChip tone="attention">2 perlu perhatian</StatusChip>
        </div>
      </div>

      <div className="relative -mt-3 ml-auto w-[236px] rounded-md border bg-card p-3 shadow-[0_12px_32px_-16px_rgba(31,35,40,0.35)] sm:absolute sm:bottom-0 sm:left-4 sm:mt-0 sm:ml-0">
        <div className="flex items-center justify-between gap-2">
          <PlateChip plate="AD1234GB" />
          <span className="font-mono text-[11px] text-muted-foreground">W2612-0041</span>
        </div>
        <p className="mt-2.5 text-sm font-semibold">Sedang dikerjakan</p>
        <div aria-hidden className="mt-2 grid grid-cols-4 gap-1">
          {[0, 1, 2, 3].map((i) => (
            <span key={i} className={cn("h-1 rounded-full", i < 3 ? "bg-primary" : "bg-muted")} />
          ))}
        </div>
        <p className="mt-2 text-[11px] text-muted-foreground">Tahap 3 dari 4 · Sirion 2018–sekarang</p>
      </div>
      <figcaption className="sr-only">Contoh tampilan status servis di HP pelanggan.</figcaption>
    </figure>
  );
}

function SectionHeading({ id, title, description, children }: { id: string; title: string; description?: string; children?: React.ReactNode }) {
  return (
    <div className="max-w-2xl">
      <h2 id={id} className="text-[24px] leading-tight font-semibold tracking-[-0.02em] text-balance sm:text-[32px]">
        {title}
      </h2>
      {description ? <p className="mt-3 text-pretty text-muted-foreground">{description}</p> : null}
      {children}
    </div>
  );
}

function ServiceGroup({ category, items }: { category: string; items: WebsiteService[] }) {
  return (
    <section aria-label={category} className="overflow-hidden rounded-md border bg-card">
      <h3 className="border-b px-4 py-3 text-sm font-semibold sm:px-5">{category}</h3>
      <ul className="divide-y">
        {items.map((service) => (
          <li key={service.id} className="px-4 py-4 sm:px-5">
            <div className="flex items-baseline justify-between gap-4">
              <p className="min-w-0 font-medium">{service.name}</p>
              <p className="shrink-0 text-right whitespace-nowrap">
                {service.priceIsFrom ? <span className="mr-1 text-xs text-muted-foreground">mulai</span> : null}
                <span className="font-semibold tabular">{formatRupiah(service.price)}</span>
              </p>
            </div>
            {service.description ? <p className="mt-1 text-sm text-pretty text-muted-foreground sm:pr-28">{service.description}</p> : null}
            <p className="mt-2 flex items-center gap-1 text-[13px] text-muted-foreground">
              <ClockIcon className="size-3.5" aria-hidden />
              Sekitar {formatDuration(service.durationMin)}
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}
