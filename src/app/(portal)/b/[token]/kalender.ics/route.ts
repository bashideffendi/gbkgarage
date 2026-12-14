import { absoluteUrl, siteConfig } from "@/config/site";
import { formatPlate } from "@/lib/plate";
import { getBookingByToken } from "@/modules/booking/queries";
import { buildIcs } from "@/modules/booking/service";
import { getPublicSiteState } from "@/modules/settings/queries";

// "Tambah ke kalender" dari /b/[token]. Bertoken, tidak di-cache.
export const dynamic = "force-dynamic";

export async function GET(_request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const booking = await getBookingByToken(token);
  if (!booking || (booking.status !== "PENDING" && booking.status !== "CONFIRMED")) {
    return new Response("Link tidak berlaku.", { status: 404, headers: { "Cache-Control": "no-store" } });
  }
  const site = await getPublicSiteState();
  const name = site.business?.name ?? siteConfig.name;
  const location = site.business ? `${site.business.name}, ${site.business.address}, ${site.business.city}` : name;
  const services = booking.services.map((s) => s.name).join(", ");
  const ics = buildIcs({
    uid: `${booking.code}@gbk-garage`,
    start: booking.slotStart,
    minutes: booking.slotMinutes,
    title: `Servis ${formatPlate(booking.plate)} di ${name}`,
    description: [`Booking ${booking.code}`, services, absoluteUrl(`/b/${token}`)].filter(Boolean).join("\n"),
    location,
    url: absoluteUrl(`/b/${token}`),
  });
  return new Response(ics, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `attachment; filename="booking-${booking.code}.ics"`,
      "Cache-Control": "no-store",
      "X-Robots-Tag": "noindex",
    },
  });
}
