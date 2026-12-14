import { describe, expect, it } from "vitest";
import type { Db } from "@/lib/db";
import { productPhotos } from "@/modules/catalog/photos";

function fakeDb(media: Array<{ id: string; key: string }>) {
  return { media: { findMany: async ({ where }: { where: { id: { in: string[] } } }) => media.filter((m) => where.id.in.includes(m.id)) } } as unknown as Db;
}

describe("foto produk", () => {
  it("memakai foto bucket pertama, lalu foto contoh, lalu kosong", async () => {
    const db = fakeDb([{ id: "m1", key: "product/2026/12/abc-full.webp" }]);
    const map = await productPhotos(db, [
      { id: "a", mediaIds: ["m1", "m2"], imageUrl: "/images/products/x.webp" },
      { id: "b", mediaIds: [], imageUrl: "/images/products/y.webp" },
      { id: "c", mediaIds: ["hilang"], imageUrl: null },
    ]);
    expect(map.get("a")).toEqual({ full: "/media/product/2026/12/abc-full.webp", thumb: "/media/product/2026/12/abc-thumb.webp" });
    expect(map.get("b")).toEqual({ full: "/images/products/y.webp", thumb: "/images/products/y.webp" });
    expect(map.has("c")).toBe(false);
  });

  it("tidak query media bila tidak ada foto bucket", async () => {
    let called = false;
    const db = { media: { findMany: async () => ((called = true), []) } } as unknown as Db;
    await productPhotos(db, [{ id: "a", mediaIds: [], imageUrl: null }]);
    expect(called).toBe(false);
  });
});
