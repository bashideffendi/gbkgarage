import { CircleAlertIcon, PackageOpenIcon } from "lucide-react";
import type { Metadata } from "next";
import { Suspense } from "react";
import { PageIntro } from "@/components/public/page-intro";
import { ProductGrid, StoreBrowser } from "@/components/public/store/store-browser";
import { StatusChip } from "@/components/ui/status-chip";
import { listStoreCatalog } from "@/modules/catalog/store-queries";
import { getPublicSiteState } from "@/modules/settings/queries";

// ISR 5 menit. Status stok di halaman ini bisa tertinggal sebentar; checkout selalu mengecek stok terbaru.
export const revalidate = 300;

export async function generateMetadata(): Promise<Metadata> {
  const { isPrototype } = await getPublicSiteState();
  return {
    title: "Sparepart Daihatsu Sirion",
    description: "Sparepart Daihatsu Sirion dengan keterangan kecocokan per generasi. Dikirim atau diambil di bengkel Kartasura.",
    robots: isPrototype ? { index: false, follow: false } : undefined,
  };
}

export default async function StorePage() {
  const [site, catalog] = await Promise.all([getPublicSiteState(), listStoreCatalog()]);
  const generations = site.generations.map((g) => ({ code: g.code, label: g.label }));

  return (
    <div className="mx-auto max-w-6xl px-4 pt-10 pb-20 sm:px-6 sm:pt-14">
      <PageIntro
        title="Sparepart Daihatsu Sirion"
        description="Pilih generasi Sirion kamu untuk melihat part yang cocok. Pesan di sini, lalu pilih dikirim ke alamatmu atau diambil di bengkel."
      >
        {site.sampleFlags.includes("catalog") ? (
          <StatusChip tone="attention" className="mt-4">
            Produk, harga, dan stok masih contoh
          </StatusChip>
        ) : null}
      </PageIntro>

      <div className="mt-10">
        {catalog.failed ? (
          <StateBox icon={<CircleAlertIcon aria-hidden />} title="Katalog belum bisa dimuat" body="Muat ulang halaman ini sebentar lagi." />
        ) : catalog.products.length === 0 ? (
          <StateBox
            icon={<PackageOpenIcon aria-hidden />}
            title="Belum ada sparepart yang dijual online"
            body="Tanyakan ketersediaan part langsung ke bengkel."
          />
        ) : (
          <Suspense
            fallback={
              <div className="grid grid-cols-1 gap-8 lg:grid-cols-[220px_minmax(0,1fr)] lg:gap-10">
                <div className="hidden lg:block" />
                <ProductGrid products={catalog.products} generations={generations} />
              </div>
            }
          >
            <StoreBrowser products={catalog.products} categories={catalog.categories} generations={generations} />
          </Suspense>
        )}
      </div>
    </div>
  );
}

function StateBox({ icon, title, body }: { icon: React.ReactNode; title: string; body: string }) {
  return (
    <div className="grid place-items-center rounded-md border border-dashed bg-card px-6 py-16 text-center [&_svg]:size-6 [&_svg]:text-muted-foreground">
      {icon}
      <p className="mt-3 font-medium">{title}</p>
      <p className="mt-1 text-sm text-muted-foreground">{body}</p>
    </div>
  );
}
