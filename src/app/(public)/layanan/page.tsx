import { ArrowRightIcon, WrenchIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { waLinkFor } from "@/components/public/public-shell";
import { SectionHeading, ServiceGroup } from "@/components/public/sections";
import { WaButton } from "@/components/public/wa-button";
import { Button } from "@/components/ui/button";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { StatusChip } from "@/components/ui/status-chip";
import { groupByCategory, listWebsiteServices } from "@/modules/catalog/queries";
import { getPublicSiteState } from "@/modules/settings/queries";

// ISR 5 menit; revalidatePath("/layanan") setelah katalog jasa diubah dari admin.
export const revalidate = 300;

export async function generateMetadata(): Promise<Metadata> {
  const { isPrototype } = await getPublicSiteState();
  return {
    title: "Layanan dan harga servis Sirion",
    description: "Daftar jasa dan paket servis Daihatsu Sirion di GBK Garage, lengkap dengan harga dan perkiraan waktu pengerjaan.",
    alternates: { canonical: "/layanan" },
    robots: isPrototype ? { index: false, follow: false } : undefined,
  };
}

export default async function ServicesPage() {
  const [site, services] = await Promise.all([getPublicSiteState(), listWebsiteServices()]);
  const waLink = waLinkFor(site, "Halo GBK Garage, saya mau tanya harga servis Sirion. (Dari halaman Layanan)");
  const groups = groupByCategory(services);

  return (
    <div className="mx-auto max-w-6xl px-4 pt-10 pb-20 sm:px-6 sm:pt-14">
      <div className="flex flex-wrap items-end justify-between gap-6">
        <SectionHeading
          as="h1"
          id="layanan-judul"
          title="Layanan dan harga"
          description="Harga bertanda “mulai” bisa bertambah sesuai kondisi mobil. Biaya tambahan selalu dikonfirmasi ke kamu sebelum dikerjakan."
        >
          {site.sampleFlags.includes("catalog") ? (
            <StatusChip tone="attention" className="mt-4">
              Harga di bawah masih contoh
            </StatusChip>
          ) : null}
        </SectionHeading>
        {groups.length > 0 ? (
          <Button asChild size="lg" className="h-11 px-4 text-[15px]">
            <Link href="/booking">
              Booking servis <ArrowRightIcon aria-hidden />
            </Link>
          </Button>
        ) : null}
      </div>

      {groups.length === 0 ? (
        <Empty className="mt-10 border bg-card">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <WrenchIcon />
            </EmptyMedia>
            <EmptyTitle>Daftar harga sedang disiapkan.</EmptyTitle>
            <EmptyDescription>Tanyakan harga servis langsung lewat WhatsApp, atau pilih jam servis dan tulis keluhanmu.</EmptyDescription>
          </EmptyHeader>
          <EmptyContent className="flex-row flex-wrap justify-center">
            <WaButton href={waLink} />
            <Button asChild variant="outline">
              <Link href="/booking">Pilih jam servis</Link>
            </Button>
          </EmptyContent>
        </Empty>
      ) : (
        <>
          <div className="mt-10 gap-6 lg:columns-2 [&>*]:mb-6 [&>*]:break-inside-avoid">
            {groups.map((group) => (
              <ServiceGroup key={group.category} category={group.category} items={group.items} />
            ))}
          </div>
          <div className="mt-6 rounded-md border bg-card p-5 sm:p-6">
            <h2 className="font-semibold">Keluhan tidak ada di daftar?</h2>
            <p className="mt-1 text-sm text-pretty text-muted-foreground">
              Pilih jam servis dan tulis keluhanmu. Mekanik akan memeriksa dan mengirim estimasi berfoto sebelum mengerjakan apa pun.
            </p>
            <div className="mt-4 flex flex-wrap gap-3">
              <Button asChild variant="outline">
                <Link href="/booking">Pilih jam servis</Link>
              </Button>
              <WaButton href={waLink} variant="outline" label="Tanya lewat WA" />
            </div>
          </div>
        </>
      )}
    </div>
  );
}
