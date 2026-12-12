import type { StoreProduct } from "./store-queries";

// Kecocokan generasi (dipakai server dan client). Kode kosong = cocok semua generasi.

type Gen = { code: string; label: string };

export function shortGenerationLabel(label: string) {
  return label.replace(/^Sirion\s+/, "");
}

export function compatibilityText(codes: string[], generations: Gen[]) {
  if (codes.length === 0) return "Cocok semua generasi Sirion";
  const labels = codes.map((c) => {
    const found = generations.find((g) => g.code === c);
    return found ? shortGenerationLabel(found.label) : c;
  });
  return `Cocok Sirion ${labels.join(", ")}`;
}

export function filterProducts<P extends Pick<StoreProduct, "categorySlug" | "compatibleGenerations">>(
  products: P[],
  category: string | null,
  generation: string | null,
) {
  return products.filter(
    (p) =>
      (!category || p.categorySlug === category) &&
      (!generation || p.compatibleGenerations.length === 0 || p.compatibleGenerations.includes(generation)),
  );
}
