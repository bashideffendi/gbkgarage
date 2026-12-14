import { ClockIcon, MapPinIcon, NavigationIcon, PhoneIcon } from "lucide-react";
import { WaButton } from "@/components/public/wa-button";
import { Button } from "@/components/ui/button";
import { siteConfig } from "@/config/site";
import { formatDuration } from "@/lib/date";
import { formatRupiah } from "@/lib/money";
import { formatPhone } from "@/lib/phone";
import { cn } from "@/lib/utils";
import type { WebsiteService } from "@/modules/catalog/queries";
import type { PublicSiteState } from "@/modules/settings/queries";
import { breakRows, openingHoursRows } from "@/modules/settings/schedule-format";

// Bagian halaman publik yang dipakai beranda, /layanan, dan /kontak.

export function SectionHeading({
  id,
  title,
  description,
  children,
  as: Tag = "h2",
}: {
  id: string;
  title: string;
  description?: string;
  children?: React.ReactNode;
  as?: "h1" | "h2";
}) {
  return (
    <div className="max-w-2xl">
      <Tag id={id} className="text-[24px] leading-tight font-semibold tracking-[-0.02em] text-balance sm:text-[32px]">
        {title}
      </Tag>
      {description ? <p className="mt-3 text-pretty text-muted-foreground">{description}</p> : null}
      {children}
    </div>
  );
}

export function ServiceGroup({ category, items }: { category: string; items: WebsiteService[] }) {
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

/** URL peta tersemat Google Maps (tanpa API key). Dicari dari nama + alamat bengkel. */
export function mapEmbedUrl(query: string): string {
  return `https://www.google.com/maps?q=${encodeURIComponent(query)}&z=16&output=embed`;
}

/** Alamat, kontak, peta, dan jam buka. */
export function LocationBlock({
  site,
  waLink,
  headingId,
  title = "Lokasi & Kontak",
  headingAs = "h2",
}: {
  site: PublicSiteState;
  waLink: string | null;
  headingId: string;
  title?: string;
  headingAs?: "h1" | "h2";
}) {
  const { business, schedule } = site;
  const city = business?.city ?? siteConfig.city;
  const hours = schedule ? openingHoursRows(schedule) : [];
  const breaks = schedule ? breakRows(schedule) : [];
  const name = business?.fullName ?? siteConfig.fullName;
  const mapQuery = [name, business?.address, city].filter(Boolean).join(", ");
  return (
    <div className="grid grid-cols-1 gap-10 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] lg:gap-14">
      <div>
        <SectionHeading id={headingId} title={title} as={headingAs} />
        <dl className="mt-8 space-y-5 text-[15px]">
          <div className="flex gap-3">
            <dt className="mt-0.5 shrink-0 text-muted-foreground">
              <MapPinIcon className="size-4" aria-hidden />
              <span className="sr-only">Alamat</span>
            </dt>
            <dd>
              <address className="not-italic">
                {business?.address ?? city}
                {business?.address ? <span className="block text-muted-foreground">{city}</span> : null}
              </address>
            </dd>
          </div>
          {business?.waNumber ? (
            <div className="flex gap-3">
              <dt className="mt-0.5 shrink-0 text-muted-foreground">
                <PhoneIcon className="size-4" aria-hidden />
                <span className="sr-only">Telepon</span>
              </dt>
              <dd>
                <a href={`tel:+${business.waNumber}`} className="font-medium tabular underline-offset-4 hover:underline">
                  {formatPhone(business.waNumber)}
                </a>
              </dd>
            </div>
          ) : null}
          {hours.length > 0 ? (
            <div className="flex gap-3">
              <dt className="mt-0.5 shrink-0 text-muted-foreground">
                <ClockIcon className="size-4" aria-hidden />
                <span className="sr-only">Jam buka</span>
              </dt>
              <dd className="min-w-0 flex-1">
                <dl className="max-w-xs space-y-1 text-sm">
                  {hours.map((row) => (
                    <div key={row.label} className="flex justify-between gap-4">
                      <dt className="text-muted-foreground">{row.label}</dt>
                      <dd className={cn("font-medium tabular", row.value === "Tutup" && "text-muted-foreground")}>{row.value}</dd>
                    </div>
                  ))}
                </dl>
                {breaks.length > 0 ? (
                  <p className="mt-2 text-[13px] text-muted-foreground">
                    Istirahat {breaks.map((row) => `${row.label.toLowerCase()} ${row.value}`).join(" · ")}
                  </p>
                ) : null}
              </dd>
            </div>
          ) : null}
        </dl>
        <div className="mt-8 flex flex-wrap gap-3">
          <WaButton href={waLink} className="h-11 px-4 text-[15px]" />
          {business?.mapsUrl ? (
            <Button asChild size="lg" variant="outline" className="h-11 px-4 text-[15px]">
              <a href={business.mapsUrl} target="_blank" rel="noopener noreferrer">
                <NavigationIcon aria-hidden /> Petunjuk Arah
              </a>
            </Button>
          ) : null}
        </div>
        {!waLink ? <p className="mt-3 text-[13px] text-muted-foreground">Nomor WhatsApp belum diatur.</p> : null}
      </div>
      <div className="relative min-h-[320px] overflow-hidden rounded-md border bg-muted lg:min-h-[440px]">
        <iframe
          title={`Peta lokasi ${name}`}
          src={mapEmbedUrl(mapQuery)}
          loading="lazy"
          referrerPolicy="no-referrer-when-downgrade"
          className="absolute inset-0 size-full border-0 grayscale-[35%]"
        />
      </div>
    </div>
  );
}
