import { ClockIcon, MapPinIcon } from "lucide-react";
import { WaButton } from "@/components/public/wa-button";
import { Button } from "@/components/ui/button";
import { siteConfig } from "@/config/site";
import { formatDuration } from "@/lib/date";
import { formatRupiah } from "@/lib/money";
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

/** Alamat, tombol WA & Maps, dan tabel jam buka. */
export function LocationBlock({
  site,
  waLink,
  headingId,
  title = "Lokasi dan jam buka",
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
  return (
    <div className="grid grid-cols-1 gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-16">
      <div>
        <SectionHeading id={headingId} title={title} as={headingAs} />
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
        <div className="self-start rounded-md border bg-card">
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
      ) : (
        <p className="text-sm text-muted-foreground">Jam buka belum diatur. Tanyakan lewat WhatsApp.</p>
      )}
    </div>
  );
}
