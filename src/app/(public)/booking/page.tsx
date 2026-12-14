import { CalendarOffIcon } from "lucide-react";
import type { Metadata } from "next";
import { waLinkFor } from "@/components/public/public-shell";
import { Breadcrumbs, PageIntro } from "@/components/public/page-intro";
import { BookingForm, type ClientDay } from "@/components/public/booking/booking-form";
import { WaButton } from "@/components/public/wa-button";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { getPublicCalendar } from "@/modules/booking/queries";
import { listWebsiteServices } from "@/modules/catalog/queries";
import { getPublicSiteState } from "@/modules/settings/queries";

// Slot berubah setiap ada booking, jadi halaman ini dinamis (SPEC 4.1), bukan ISR.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Booking servis",
  description: "Pilih layanan dan jam servis Daihatsu Sirion di GBK Garage. Slot yang masih kosong langsung terlihat.",
};

const dayLabel = new Intl.DateTimeFormat("id-ID", { timeZone: "UTC", weekday: "short", day: "numeric", month: "short" });

function labelParts(dateKey: string) {
  const parts = dayLabel.formatToParts(new Date(`${dateKey}T00:00:00.000Z`));
  const get = (type: string) => (parts.find((p) => p.type === type)?.value ?? "").replace(/\.$/, "");
  return { weekday: get("weekday"), day: get("day"), month: get("month") };
}

type Props = { searchParams: Promise<{ layanan?: string | string[] }> };

export default async function BookingPage({ searchParams }: Props) {
  const [site, services, calendar, params] = await Promise.all([
    getPublicSiteState(),
    listWebsiteServices(),
    getPublicCalendar().catch((error: unknown) => {
      console.error("[booking] kalender gagal dimuat", error);
      return undefined;
    }),
    searchParams,
  ]);
  const waLink = waLinkFor(site, "Halo GBK Garage, saya mau booking servis.");

  const preselected = [params.layanan ?? []].flat();
  const initialServiceIds = services.filter((s) => preselected.includes(s.slug) || preselected.includes(s.id)).map((s) => s.id);

  const days: ClientDay[] | null = calendar
    ? calendar.days.map((d) => ({
        date: d.date,
        label: labelParts(d.date),
        closed: d.closed,
        closedReason: d.closedReason,
        slots: d.slots.map((s) => ({ time: s.time, state: s.state, remaining: s.remaining })),
      }))
    : null;

  return (
    <div className="mx-auto max-w-6xl px-4 pt-8 pb-20 sm:px-6">
      <Breadcrumbs items={[{ href: "/", label: "Beranda" }, { label: "Booking servis" }]} />
      <div className="mt-6">
        <PageIntro
          title="Booking servis"
          description="Pilih layanan dan jam yang masih kosong. Setelah dikirim, kamu langsung dapat link untuk cek status booking, dan bengkel mengonfirmasi lewat WhatsApp."
        />
      </div>

      <div className="mt-8">
        {days === null ? (
          <Empty className="border bg-card">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <CalendarOffIcon />
              </EmptyMedia>
              <EmptyTitle>{calendar === undefined ? "Jadwal booking gagal dimuat." : "Jadwal booking belum dibuka."}</EmptyTitle>
              <EmptyDescription>
                {calendar === undefined ? "Muat ulang halaman ini sebentar lagi, atau booking lewat WhatsApp." : "Untuk sementara, booking lewat WhatsApp bengkel."}
              </EmptyDescription>
            </EmptyHeader>
            <EmptyContent>
              <WaButton href={waLink} />
            </EmptyContent>
          </Empty>
        ) : (
          <BookingForm
            days={days}
            services={services.map((s) => ({
              id: s.id,
              name: s.name,
              category: s.category,
              price: s.price,
              priceIsFrom: s.priceIsFrom,
              durationMin: s.durationMin,
            }))}
            generations={site.generations.map((g) => ({ code: g.code, label: g.label }))}
            initialServiceIds={initialServiceIds}
          />
        )}
      </div>
    </div>
  );
}
