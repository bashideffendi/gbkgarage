"use client";

import { SearchXIcon } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { compatibilityText, filterProducts, shortGenerationLabel } from "@/modules/catalog/compat";
import type { StoreCategory, StoreProduct } from "@/modules/catalog/store-queries";
import { ProductCard } from "./product-card";

type Gen = { code: string; label: string };

export function ProductGrid({ products, generations }: { products: StoreProduct[]; generations: Gen[] }) {
  return (
    <ul className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
      {products.map((product) => (
        <li key={product.id} className="flex min-w-0">
          <ProductCard product={product} compatibility={compatibilityText(product.compatibleGenerations, generations)} />
        </li>
      ))}
    </ul>
  );
}

export function StoreBrowser({
  products,
  categories,
  generations,
}: {
  products: StoreProduct[];
  categories: StoreCategory[];
  generations: Gen[];
}) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const category = categories.some((c) => c.slug === params.get("kategori")) ? params.get("kategori") : null;
  const generation = generations.some((g) => g.code === params.get("generasi")) ? params.get("generasi") : null;
  const shown = filterProducts(products, category, generation);
  const selectedGen = generations.find((g) => g.code === generation);

  function update(key: "kategori" | "generasi", value: string | null) {
    const next = new URLSearchParams(params.toString());
    if (value) next.set(key, value);
    else next.delete(key);
    const query = next.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  }

  return (
    <div className="grid grid-cols-1 gap-8 lg:grid-cols-[220px_minmax(0,1fr)] lg:gap-10">
      <aside className="min-w-0 space-y-6 lg:sticky lg:top-24 lg:self-start">
        <FilterGroup label="Generasi Sirion kamu">
          <Pill active={!generation} onClick={() => update("generasi", null)}>
            Semua generasi
          </Pill>
          {generations.map((g) => (
            <Pill key={g.code} active={generation === g.code} onClick={() => update("generasi", g.code)}>
              {shortGenerationLabel(g.label)}
            </Pill>
          ))}
        </FilterGroup>
        <FilterGroup label="Kategori">
          <Pill active={!category} onClick={() => update("kategori", null)}>
            Semua kategori
          </Pill>
          {categories.map((c) => (
            <Pill key={c.slug} active={category === c.slug} onClick={() => update("kategori", c.slug)}>
              {c.name}
            </Pill>
          ))}
        </FilterGroup>
      </aside>

      <div className="min-w-0">
        <p className="mb-4 text-[13px] text-muted-foreground" aria-live="polite">
          {shown.length} part{selectedGen ? ` cocok untuk ${selectedGen.label}` : ""}
        </p>
        {shown.length > 0 ? (
          <ProductGrid products={shown} generations={generations} />
        ) : (
          <div className="grid place-items-center rounded-md border border-dashed bg-card px-6 py-16 text-center">
            <SearchXIcon className="size-6 text-muted-foreground" aria-hidden />
            <p className="mt-3 font-medium">Belum ada part untuk pilihan ini</p>
            <p className="mt-1 max-w-sm text-sm text-muted-foreground">Coba kategori lain, atau tampilkan semua part untuk generasi ini.</p>
            <Button type="button" variant="outline" className="mt-5" onClick={() => update("kategori", null)}>
              Tampilkan semua kategori
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}

function FilterGroup({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div role="group" aria-label={label}>
      <p className="mb-2 text-[13px] font-medium text-muted-foreground">{label}</p>
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 lg:mx-0 lg:flex-col lg:items-stretch lg:overflow-visible lg:px-0">{children}</div>
    </div>
  );
}

function Pill({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "shrink-0 rounded-md border px-3 py-2 text-left text-[13px] font-medium whitespace-nowrap transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
        active ? "border-foreground bg-foreground text-background" : "bg-card text-foreground hover:bg-muted",
      )}
    >
      {children}
    </button>
  );
}
