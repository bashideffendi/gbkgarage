import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parseStockCsv, splitCsvLine } from "@/modules/catalog/csv";

const fixture = (name: string) => readFileSync(path.join(__dirname, "..", "fixtures", name), "utf8");

describe("splitCsvLine", () => {
  it("mendukung kutip dan kutip ganda di dalam sel", () => {
    expect(splitCsvLine('a,"b, c","say ""hi"""', ",")).toEqual(["a", "b, c", 'say "hi"']);
  });
});

describe("parseStockCsv", () => {
  it("membaca file contoh dengan pemisah titik koma dan format Rp", () => {
    const { rows, errors } = parseStockCsv(fixture("stok-awal.csv"));
    expect(errors).toEqual([]);
    expect(rows).toHaveLength(3);
    expect(rows[0]).toMatchObject({ sku: "IMP-001", price: 185000, cost: 120000, qty: 12, minStock: 4, barcode: "8990000000011" });
    expect(rows[1]).toMatchObject({ name: "Filter Oli; Tipe B", cost: 28000, barcode: null });
    expect(rows[2]).toMatchObject({ sku: "FLT-OLI-01", price: 95000, cost: null, minStock: null });
  });

  it("melaporkan baris salah tanpa menolak baris yang benar", () => {
    const { rows, errors } = parseStockCsv(fixture("stok-awal-salah.csv"));
    expect(rows.map((r) => r.sku)).toEqual(["BAIK-1"]);
    expect(rows[0]!.price).toBe(35000);
    expect(errors.map((e) => e.line)).toEqual([2, 4]);
    expect(errors[0]!.message).toMatch(/SKU/);
    expect(errors[0]!.message).toMatch(/harga/);
    expect(errors[1]!.message).toMatch(/SKU sama dengan baris 3/);
  });

  it("menolak header tanpa kolom wajib", () => {
    const { rows, errors } = parseStockCsv("sku,nama\nA1,Busi");
    expect(rows).toEqual([]);
    expect(errors[0]!.message).toMatch(/kategori, harga, stok/);
  });
});
