import { describe, expect, it } from "vitest";
import { autoRepairJsonLd, jsonLdString, productJsonLd } from "@/lib/seo";

const schedule = {
  days: [
    { open: null, close: null, breaks: [] },
    ...Array.from({ length: 6 }, () => ({ open: "08:00", close: "16:00", breaks: [] })),
  ],
};

describe("JSON-LD", () => {
  it("AutoRepair memuat jam buka hanya untuk hari buka", () => {
    const data = autoRepairJsonLd({
      isPrototype: false,
      sampleFlags: [],
      business: { name: "GBK", fullName: "GBK Garage", address: "Jl. Contoh 1", city: "Kartasura", mapsUrl: null, waNumber: "6281234567890" },
      schedule: schedule as never,
      generations: [],
    });
    expect(data["@type"]).toBe("AutoRepair");
    expect(data.telephone).toBe("+6281234567890");
    expect(data.openingHoursSpecification).toHaveLength(6);
  });

  it("Product memakai IDR dan status stok schema.org", () => {
    const data = productJsonLd({
      id: "p1",
      slug: "kampas-rem",
      name: "Kampas rem",
      sku: "KR-1",
      description: null,
      categorySlug: "rem",
      categoryName: "Rem",
      compatibleGenerations: [],
      unit: "set",
      price: 150000,
      weightGram: 500,
      imageUrl: null,
      stock: "OUT",
    }) as { offers: { priceCurrency: string; availability: string } };
    expect(data.offers.priceCurrency).toBe("IDR");
    expect(data.offers.availability).toBe("https://schema.org/OutOfStock");
  });

  it("jsonLdString meng-escape tag penutup script", () => {
    expect(jsonLdString({ a: "</script>" })).not.toContain("</script>");
  });
});
