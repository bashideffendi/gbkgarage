import { ArrowDownIcon, CameraIcon, ClockIcon, MapPinIcon, WalletIcon } from "lucide-react";
import type { Metadata } from "next";
import { ServicePreview } from "@/components/public/service-preview";
import { SiteFooter } from "@/components/public/site-footer";
import { SiteHeader } from "@/components/public/site-header";
import { FloatingWa, WaButton } from "@/components/public/wa-button";
import { PublicTrialBar } from "@/components/sample-banner";
import { Button } from "@/components/ui/button";
import { StatusChip } from "@/components/ui/status-chip";
import { siteConfig } from "@/config/site";
import { formatDuration } from "@/lib/date";
import { formatRupiah } from "@/lib/money";
import { buildWaLink } from "@/lib/wa";
import { groupByCategory, listWebsiteServices, type WebsiteService } from "@/modules/catalog/queries";
import { getPublicSiteState } from "@/modules/settings/queries";
import { breakRows, openingHoursRows } from "@/modules/settings/schedule-format";

// Halaman publik: ISR 5 menit. Di Railway, build memakai fallback (DB tidak terjangkau saat build), lalu diperbarui
// di runtime. Setelah Setting atau katalog jasa diubah dari admin, panggil revalidatePath("/").
export const revalidate = 300;

const WA_MESSAGE = "Halo GBK Garage, saya mau tanya servis Sirion. (Dari halaman Beranda)";

// Alur servis sesuai prinsip SPEC bagian 0: pelanggan selalu tahu dan memutuskan.
const STEPS = [
  {
    title: "Booking jam servis",
    body: "Pilih layanan dan jam yang masih tersedia, lalu tulis keluhan mobilmu.",
  },
  {
    title: "Inspeksi berfoto",
    body: "Mekanik memeriksa mobil dan memotret setiap temuan. Tiap temuan diberi status baik, perlu perhatian, atau segera ditangani.",
  },
  {
    title: "Kamu yang memutuskan",
    body: "Estimasi biaya dikirim lewat link. Setujui semua atau sebagian. Pekerjaan tambahan tidak dikerjakan sebelum kamu setujui.",
  },
  {
    title: "Lacak lalu bayar",
    body: "Pantau status servis dari HP. Bayar tunai di bengkel, atau transfer/QRIS lalu unggah bukti bayar dari link yang sama.",
  },
];

export async function generateMetadata(): Promise<Metadata> {
  const { isPrototype } = await getPublicSiteState();
  return {
    title: { absolute: `${siteConfig.fullName} · Bengkel Daihatsu Sirion Kartasura` },
    description: siteConfig.description,
    robots: isPrototype ? { index: false, follow: false } : undefined,
  };
}

export default async function HomePage() {
  const [{ isPrototype, sampleFlags, business, schedule, generations }, services] = await Promise.all([
    getPublicSiteState(),
    listWebsiteServices(),
  ]);
  const name = business?.name ?? siteConfig.name;
  const city = business?.city ?? siteConfig.city;
  const waLink = business?.waNumber ? buildWaLink(business.waNumber, WA_MESSAGE) : null;
  const hours = schedule ? openingHoursRows(schedule) : [];
  const breaks = schedule ? breakRows(schedule) : [];
  const mainHours = hours.find((row) => row.value !== "Tutup");

  return (
    <div className="flex min-h-svh flex-col text-base">
      {isPrototype ? <PublicTrialBar /> : null}
      <SiteHeader name={name} waLink={waLink} />

      <main className="flex-1">
        {/* Layar pertama: bengkel apa, di mana, dan cara booking (SPEC 7.1). */}
        <section aria-labelledby="judul" className="border-b">
          <div className="mx-auto grid max-w-6xl grid-cols-1 gap-12 px-4 pt-12 pb-16 sm:px-6 sm:pt-20 sm:pb-24 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] lg:items-center lg:gap-16">
            <div>
              <p className="flex items-center gap-1.5 text-[13px] font-medium text-primary">
                <MapPinIcon className="size-3.5" aria-hidden />
                {city}
              </p>
              <h1
                id="judul"
                className="mt-4 text-[28px] leading-[1.15] font-semibold tracking-[-0.02em] text-balance sm:text-[36px]"
              >
                Bengkel spesialis Daihatsu Sirion
              </h1>
              <p className="mt-4 max-w-xl text-pretty text-muted-foreground">
                Perawatan dan perbaikan untuk Sirion semua generasi. Setiap temuan difoto dan bisa kamu lihat dari HP,
                dan pekerjaan tambahan baru dikerjakan setelah kamu setujui.
              </p>

              <div className="mt-8 flex flex-wrap gap-3">
                <WaButton href={waLink} className="h-11 px-4 text-[15px]" />
                <Button asChild size="lg" variant="outline" className="h-11 px-4 text-[15px]">
                  <a href="#layanan">
                    Lihat harga servis <ArrowDownIcon aria-hidden />
                  </a>
                </Button>
              </div>
              <p className="mt-3 text-[13px] text-muted-foreground">
                {waLink
                  ? "Booking online sedang disiapkan. Untuk sekarang, booking lewat WhatsApp."
                  : "Nomor WhatsApp belum diatur."}
              </p>

              <dl className="mt-10 grid gap-px overflow-hidden rounded-md border bg-border sm:grid-cols-3">
                {mainHours ? (
                  <Fact icon={<ClockIcon aria-hidden />} label="Jam buka" value={mainHours.label} detail={mainHours.value} />
                ) : null}
                <Fact icon={<MapPinIcon aria-hidden />} label="Lokasi" value={city} />
                <Fact icon={<WalletIcon aria-hidden />} label="Pembayaran" value="Tunai, transfer, QRIS" />
              </dl>
            </div>

            <ServicePreview />
          </div>
        </section>

        {generations.length > 0 ? (
          <section aria-labelledby="generasi" className="border-b bg-card">
            <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-5 sm:flex-row sm:items-center sm:gap-6 sm:px-6">
              <h2 id="generasi" className="shrink-0 text-[13px] font-medium text-muted-foreground">
                Generasi yang ditangani
              </h2>
              <ul className="flex flex-wrap gap-2">
                {generations.map((generation) => (
                  <li key={generation.code} className="rounded-sm border px-2.5 py-1 text-[13px] font-medium tabular">
                    {generation.label}
                  </li>
                ))}
              </ul>
            </div>
          </section>
        ) : null}

        <section id="cara-kerja" aria-labelledby="cara-kerja-judul" className="scroll-mt-14 border-b bg-card">
          <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-24">
            <SectionHeading
              id="cara-kerja-judul"
              title="Kamu tahu kondisi mobil sebelum pekerjaan dimulai"
              description="Alur servis di GBK Garage, dari booking sampai mobil diambil."
            />
            <ol className="mt-12 grid gap-10 sm:grid-cols-2 lg:grid-cols-4 lg:gap-8">
              {STEPS.map((step, index) => (
                <li key={step.title} className="relative border-t pt-5">
                  <span aria-hidden className="absolute -top-px left-0 h-0.5 w-8 bg-primary" />
                  <p className="text-[13px] font-medium text-primary tabular">{String(index + 1).padStart(2, "0")}</p>
                  <h3 className="mt-2 font-semibold">{step.title}</h3>
                  <p className="mt-2 text-sm text-muted-foreground">{step.body}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {services.length > 0 ? (
          <section id="layanan" aria-labelledby="layanan-judul" className="scroll-mt-14 border-b">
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
            </div>
          </section>
        ) : null}

        <section id="lokasi" aria-labelledby="lokasi-judul" className="scroll-mt-14 bg-card">
          <div className="mx-auto grid max-w-6xl grid-cols-1 gap-10 px-4 py-16 sm:px-6 sm:py-24 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:gap-16">
            <div className="order-last grid aspect-[16/11] place-items-center rounded-md border bg-muted text-muted-foreground lg:order-first">
              <span className="flex flex-col items-center gap-2 text-[13px]">
                <CameraIcon className="size-5" aria-hidden />
                Foto bengkel
              </span>
            </div>

            <div>
              <SectionHeading id="lokasi-judul" title="Lokasi dan jam buka" />
              <address className="mt-4 flex items-start gap-2 text-muted-foreground not-italic">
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

              {hours.length > 0 ? (
                <div className="mt-8 rounded-md border">
                  <dl className="divide-y text-sm">
                    {hours.map((row) => (
                      <div key={row.label} className="flex justify-between gap-4 px-4 py-3">
                        <dt className="text-muted-foreground">{row.label}</dt>
                        <dd className="font-medium tabular">{row.value}</dd>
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

              {business?.mapsUrl || waLink ? (
                <div className="mt-6 flex flex-wrap gap-3">
                  {waLink ? <WaButton href={waLink} className="h-11 px-4 text-[15px]" /> : null}
                  {business?.mapsUrl ? (
                    <Button asChild size="lg" variant="outline" className="h-11 px-4 text-[15px]">
                      <a href={business.mapsUrl} target="_blank" rel="noopener noreferrer">
                        Buka di Google Maps
                      </a>
                    </Button>
                  ) : null}
                </div>
              ) : null}
            </div>
          </div>
        </section>
      </main>

      <SiteFooter
        name={name}
        fullName={business?.fullName ?? siteConfig.fullName}
        address={business ? `${business.address}, ${business.city}` : city}
      />
      <FloatingWa href={waLink} />
    </div>
  );
}

function SectionHeading({
  id,
  title,
  description,
  children,
}: {
  id: string;
  title: string;
  description?: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="max-w-2xl">
      <h2 id={id} className="text-[20px] leading-tight font-semibold tracking-[-0.01em] text-balance sm:text-[28px]">
        {title}
      </h2>
      {description ? <p className="mt-3 text-pretty text-muted-foreground">{description}</p> : null}
      {children}
    </div>
  );
}

function Fact({ icon, label, value, detail }: { icon: React.ReactNode; label: string; value: string; detail?: string }) {
  return (
    <div className="bg-card px-4 py-3">
      <dt className="flex items-center gap-1.5 text-[13px] text-muted-foreground [&_svg]:size-3.5">
        {icon}
        {label}
      </dt>
      <dd className="mt-1 text-sm font-medium">
        {value}
        {detail ? <span className="block whitespace-nowrap text-muted-foreground tabular">{detail}</span> : null}
      </dd>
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
            {service.description ? (
              <p className="mt-1 text-sm text-pretty text-muted-foreground sm:pr-28">{service.description}</p>
            ) : null}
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
