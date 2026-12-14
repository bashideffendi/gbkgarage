import { CheckIcon, MinusIcon, PackageCheckIcon, StoreIcon, TruckIcon } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { JsonLd } from "@/components/public/json-ld";
import { Breadcrumbs } from "@/components/public/page-intro";
import { AddToCartPanel } from "@/components/public/store/add-to-cart";
import { ProductImage, STOCK_TONE } from "@/components/public/store/product-card";
import { ProductGrid } from "@/components/public/store/store-browser";
import { StatusChip } from "@/components/ui/status-chip";
import { STOCK_STATUS_LABEL } from "@/lib/labels";
import { formatRupiah } from "@/lib/money";
import { productJsonLd } from "@/lib/seo";
import { cn } from "@/lib/utils";
import { compatibilityText, shortGenerationLabel } from "@/modules/catalog/compat";
import { photoCredit } from "@/modules/catalog/sample-photos";
import { getStoreProduct, listStoreCatalog } from "@/modules/catalog/store-queries";
import { getPublicSiteState } from "@/modules/settings/queries";

export const revalidate = 300;

// Tidak ada halaman yang dibangun saat build (DB Railway tidak terjangkau saat build); semua dibuat saat diminta lalu di-cache.
export function generateStaticParams() {
  return [];
}

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const [site, product] = await Promise.all([getPublicSiteState(), getStoreProduct(slug)]);
  if (!product) return { title: "Produk tidak ditemukan" };
  return {
    title: product.name,
    description: product.description ?? `${product.name} untuk Daihatsu Sirion.`,
    robots: site.isPrototype ? { index: false, follow: false } : undefined,
  };
}

function formatWeight(gram: number) {
  return gram >= 1000 ? `${(gram / 1000).toLocaleString("id-ID", { maximumFractionDigits: 1 })} kg` : `${gram} gram`;
}

export default async function ProductPage({ params }: Props) {
  const { slug } = await params;
  const [site, product, catalog] = await Promise.all([getPublicSiteState(), getStoreProduct(slug), listStoreCatalog()]);
  if (!product) notFound();

  const generations = site.generations.map((g) => ({ code: g.code, label: g.label }));
  const soldOut = product.stock === "OUT";
  const credit = photoCredit(product.imageUrl);
  const related = catalog.products.filter((p) => p.categorySlug === product.categorySlug && p.id !== product.id).slice(0, 4);

  return (
    <div className="mx-auto max-w-6xl px-4 pt-8 pb-20 sm:px-6">
      <JsonLd data={productJsonLd(product)} />
      <Breadcrumbs
        items={[
          { href: "/toko", label: "Sparepart" },
          { href: `/toko?kategori=${product.categorySlug}`, label: product.categoryName },
          { label: product.name },
        ]}
      />

      <div className="mt-6 grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-14">
        <figure>
          <ProductImage src={product.imageUrl} alt={product.name} priority className="rounded-md border" />
          {credit ? (
            <figcaption className="mt-2 text-xs text-muted-foreground">
              Foto contoh: {credit.author ? `${credit.author}, ` : ""}
              {credit.licenseUrl ? (
                <a href={credit.licenseUrl} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:text-foreground">
                  {credit.license}
                </a>
              ) : (
                credit.license
              )}
              , via{" "}
              <a href={credit.sourceUrl} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:text-foreground">
                Wikimedia Commons
              </a>
              . Dipotong dan dikompres.
            </figcaption>
          ) : null}
        </figure>

        <div>
          <p className="text-[13px] font-medium text-primary">{product.categoryName}</p>
          <h1 className="mt-2 text-[28px] leading-tight font-semibold tracking-[-0.02em] text-balance sm:text-[32px]">{product.name}</h1>
          <p className="mt-2 text-sm text-muted-foreground">{compatibilityText(product.compatibleGenerations, generations)}</p>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <p className="text-[28px] font-semibold tracking-[-0.01em] tabular">{formatRupiah(product.price)}</p>
            <span className="text-sm text-muted-foreground">per {product.unit}</span>
            <StatusChip tone={STOCK_TONE[product.stock]}>{STOCK_STATUS_LABEL[product.stock]}</StatusChip>
          </div>

          <div className="mt-6">
            <AddToCartPanel productId={product.id} name={product.name} soldOut={soldOut} unit={product.unit} />
          </div>

          <ul className="mt-6 divide-y rounded-md border bg-card text-sm">
            <li className="flex gap-3 px-4 py-3">
              <StoreIcon className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
              <span>
                <span className="font-medium">Ambil di bengkel</span>
                <span className="block text-muted-foreground">Tanpa ongkir. Ambil setelah pesanan berstatus siap diambil.</span>
              </span>
            </li>
            <li className="flex gap-3 px-4 py-3">
              <TruckIcon className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
              <span>
                <span className="font-medium">Kirim ke alamat</span>
                <span className="block text-muted-foreground">Ongkir diisi bengkel di halaman pesananmu sebelum kamu membayar.</span>
              </span>
            </li>
          </ul>

          {generations.length > 0 ? (
            <section aria-labelledby="kecocokan" className="mt-8">
              <h2 id="kecocokan" className="text-sm font-semibold">
                Kecocokan Generasi
              </h2>
              <ul className="mt-3 grid grid-cols-1 gap-px overflow-hidden rounded-md border bg-border text-sm sm:grid-cols-2">
                {generations.map((g) => {
                  const fits = product.compatibleGenerations.length === 0 || product.compatibleGenerations.includes(g.code);
                  return (
                    <li key={g.code} className="flex items-center justify-between gap-3 bg-card px-4 py-2.5">
                      <span className={cn(!fits && "text-muted-foreground")}>Sirion {shortGenerationLabel(g.label)}</span>
                      {fits ? (
                        <span className="inline-flex items-center gap-1 text-[13px] font-medium text-ok">
                          <CheckIcon className="size-3.5" aria-hidden /> Cocok
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[13px] text-muted-foreground">
                          <MinusIcon className="size-3.5" aria-hidden /> Tidak cocok
                        </span>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          ) : null}

          {product.description ? (
            <section aria-labelledby="deskripsi" className="mt-8">
              <h2 id="deskripsi" className="text-sm font-semibold">
                Keterangan
              </h2>
              <p className="mt-2 text-pretty text-muted-foreground">{product.description}</p>
            </section>
          ) : null}

          <dl className="mt-8 grid grid-cols-3 gap-px overflow-hidden rounded-md border bg-border text-sm">
            {[
              ["Kode part", product.sku],
              ["Satuan", product.unit],
              ["Berat kirim", formatWeight(product.weightGram)],
            ].map(([label, value]) => (
              <div key={label} className="bg-card px-3 py-2.5">
                <dt className="text-xs text-muted-foreground">{label}</dt>
                <dd className="mt-0.5 font-medium break-words tabular">{value}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>

      {related.length > 0 ? (
        <section aria-labelledby="terkait" className="mt-16 border-t pt-10">
          <div className="mb-5 flex items-center gap-2">
            <PackageCheckIcon className="size-4 text-muted-foreground" aria-hidden />
            <h2 id="terkait" className="font-semibold">
              Part Lain di {product.categoryName.toLowerCase()}
            </h2>
          </div>
          <ProductGrid products={related} generations={generations} />
        </section>
      ) : null}
    </div>
  );
}
