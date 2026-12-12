import { MapPinIcon, MessageCircleIcon, WrenchIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { PublicTrialBar } from "@/components/sample-banner";
import { Button } from "@/components/ui/button";
import { siteConfig } from "@/config/site";
import { buildWaLink } from "@/lib/wa";
import { getPublicSiteState } from "@/modules/settings/queries";
import type { Schedule } from "@/modules/settings/schema";

// Halaman publik: ISR 5 menit. Build memakai fallback (DB tidak terjangkau saat build), lalu diperbarui di runtime.
// Setelah Setting diubah dari admin, panggil revalidatePath("/").
export const revalidate = 300;

const DAY_NAMES = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];

export async function generateMetadata(): Promise<Metadata> {
  const { isPrototype } = await getPublicSiteState();
  return {
    title: { absolute: `${siteConfig.fullName} · Bengkel Daihatsu Sirion Kartasura` },
    robots: isPrototype ? { index: false, follow: false } : undefined,
  };
}

/** Kelompokkan hari dengan jam yang sama: "Senin - Kamis, Sabtu 08.00 - 16.00". Urutan mulai Senin. */
function scheduleRows(schedule: Schedule) {
  const order = [1, 2, 3, 4, 5, 6, 0];
  const rows: Array<{ days: string[]; hours: string }> = [];
  for (const index of order) {
    const day = schedule.days[index];
    const hours = day?.open && day.close ? `${day.open.replace(":", ".")} - ${day.close.replace(":", ".")}` : "Tutup";
    const name = DAY_NAMES[index] ?? "";
    const last = rows.at(-1);
    if (last && last.hours === hours) last.days.push(name);
    else rows.push({ days: [name], hours });
  }
  return rows.map((r) => ({
    label: r.days.length > 2 ? `${r.days[0]} - ${r.days.at(-1)}` : r.days.join(", "),
    hours: r.hours,
  }));
}

export default async function HomePage() {
  const { isPrototype, business, schedule } = await getPublicSiteState();
  const waLink = business?.waNumber ? buildWaLink(business.waNumber, "Halo GBK Garage, saya mau tanya servis Sirion.") : null;

  return (
    <div className="flex min-h-svh flex-col text-base">
      {isPrototype ? <PublicTrialBar /> : null}
      <header className="border-b bg-card">
        <div className="mx-auto flex h-14 max-w-5xl items-center gap-2 px-4">
          <WrenchIcon className="size-5 text-primary" aria-hidden />
          <span className="font-semibold tracking-tight">{business?.name ?? siteConfig.name}</span>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-10 sm:py-16">
        <div className="max-w-2xl space-y-4">
          <p className="text-sm font-medium text-primary">{business?.city ?? siteConfig.city}</p>
          <h1 className="text-[28px] leading-tight font-semibold tracking-tight sm:text-4xl">
            Bengkel spesialis Daihatsu Sirion
          </h1>
          <p className="text-muted-foreground">
            Servis berkala, perbaikan, dan sparepart khusus Sirion semua generasi. Booking online, lacak servis, dan
            toko sparepart sedang disiapkan.
          </p>
          <div className="flex flex-wrap items-center gap-3 pt-2">
            {waLink ? (
              <Button asChild size="lg">
                <a href={waLink} target="_blank" rel="noopener noreferrer">
                  <MessageCircleIcon aria-hidden /> Chat WhatsApp
                </a>
              </Button>
            ) : (
              <div className="space-y-1">
                <Button size="lg" disabled>
                  <MessageCircleIcon aria-hidden /> Chat WhatsApp
                </Button>
                <p className="text-[13px] text-muted-foreground">Nomor WhatsApp belum diatur.</p>
              </div>
            )}
          </div>
        </div>

        <div className="mt-12 grid gap-4 sm:grid-cols-2">
          {schedule ? (
            <section className="rounded-md border bg-card p-4" aria-labelledby="jam-buka">
              <h2 id="jam-buka" className="text-sm font-semibold">
                Jam buka
              </h2>
              <dl className="mt-2 space-y-1 text-sm">
                {scheduleRows(schedule).map((row) => (
                  <div key={row.label} className="flex justify-between gap-4">
                    <dt className="text-muted-foreground">{row.label}</dt>
                    <dd className="tabular">{row.hours}</dd>
                  </div>
                ))}
              </dl>
            </section>
          ) : null}
          <section className="rounded-md border bg-card p-4" aria-labelledby="lokasi">
            <h2 id="lokasi" className="text-sm font-semibold">
              Lokasi
            </h2>
            <p className="mt-2 flex items-start gap-2 text-sm text-muted-foreground">
              <MapPinIcon className="mt-0.5 size-4 shrink-0" aria-hidden />
              {business?.address ?? siteConfig.city}
            </p>
          </section>
        </div>
      </main>

      <footer className="border-t">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-4 text-[13px] text-muted-foreground">
          <span>{business?.fullName ?? siteConfig.fullName}</span>
          <Link href="/masuk" className="hover:text-foreground hover:underline">
            Masuk tim
          </Link>
        </div>
      </footer>
    </div>
  );
}
