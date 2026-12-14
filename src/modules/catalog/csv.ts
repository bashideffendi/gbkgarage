// Impor stok awal dari CSV (SPEC 14 F3, [T14]). Murni, diuji di tests/unit/stock-csv.test.ts.
// Kolom (judul, urutan bebas, huruf besar/kecil bebas):
//   sku*, nama*, kategori*, harga*, modal, stok*, minimum, barcode, satuan
// Pemisah koma atau titik koma (Excel berbahasa Indonesia). Angka boleh "Rp1.250.000".

export type StockCsvRow = {
  line: number;
  sku: string;
  name: string;
  category: string;
  price: number;
  cost: number | null;
  qty: number;
  minStock: number | null;
  barcode: string | null;
  unit: string | null;
};

export type StockCsvResult = { rows: StockCsvRow[]; errors: Array<{ line: number; message: string }> };

export const STOCK_CSV_MAX_ROWS = 2000;

const ALIASES: Record<string, keyof Omit<StockCsvRow, "line">> = {
  sku: "sku",
  kode: "sku",
  nama: "name",
  name: "name",
  kategori: "category",
  category: "category",
  harga: "price",
  "harga jual": "price",
  price: "price",
  modal: "cost",
  "harga modal": "cost",
  cost: "cost",
  stok: "qty",
  qty: "qty",
  jumlah: "qty",
  minimum: "minStock",
  "stok minimum": "minStock",
  min: "minStock",
  barcode: "barcode",
  satuan: "unit",
  unit: "unit",
};
const REQUIRED = ["sku", "name", "category", "price", "qty"] as const;
const REQUIRED_LABEL: Record<(typeof REQUIRED)[number], string> = { sku: "sku", name: "nama", category: "kategori", price: "harga", qty: "stok" };

/** Pecah satu baris CSV, mendukung kutip ganda ("a, b") dan "" di dalam kutip. */
export function splitCsvLine(line: string, sep: string): string[] {
  const out: string[] = [];
  let cur = "";
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cur += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === sep) {
      out.push(cur);
      cur = "";
    } else cur += ch;
  }
  out.push(cur);
  return out.map((c) => c.trim());
}

function parseInt0(text: string): number | null {
  const t = text.trim();
  if (t === "") return null;
  if (/[a-zA-Z]/.test(t.replace(/^rp/i, ""))) return NaN;
  if (t.startsWith("-")) return NaN;
  const digits = t.replace(/[^\d]/g, "");
  return digits === "" ? NaN : Number(digits);
}

export function parseStockCsv(text: string): StockCsvResult {
  const lines = text.replace(/^﻿/, "").split(/\r?\n/);
  const headerIdx = lines.findIndex((l) => l.trim() !== "");
  if (headerIdx < 0) return { rows: [], errors: [{ line: 1, message: "File kosong." }] };
  const header = lines[headerIdx] ?? "";
  const sep = (header.match(/;/g)?.length ?? 0) > (header.match(/,/g)?.length ?? 0) ? ";" : ",";
  const cols = splitCsvLine(header, sep).map((h) => ALIASES[h.toLowerCase().replace(/\*$/, "").trim()]);
  const missing = REQUIRED.filter((r) => !cols.includes(r));
  if (missing.length > 0) return { rows: [], errors: [{ line: headerIdx + 1, message: `Kolom wajib belum ada: ${missing.map((m) => REQUIRED_LABEL[m]).join(", ")}.` }] };

  const rows: StockCsvRow[] = [];
  const errors: StockCsvResult["errors"] = [];
  const seen = new Map<string, number>();
  for (let i = headerIdx + 1; i < lines.length; i++) {
    const raw = lines[i] ?? "";
    if (raw.trim() === "") continue;
    const line = i + 1;
    if (rows.length + errors.length >= STOCK_CSV_MAX_ROWS) {
      errors.push({ line, message: `Maksimal ${STOCK_CSV_MAX_ROWS} baris per impor.` });
      break;
    }
    const cells = splitCsvLine(raw, sep);
    const get = (key: keyof Omit<StockCsvRow, "line">) => {
      const idx = cols.indexOf(key);
      return idx >= 0 ? (cells[idx] ?? "") : "";
    };
    const sku = get("sku").toUpperCase().replace(/\s+/g, "");
    const name = get("name");
    const category = get("category");
    const price = parseInt0(get("price"));
    const cost = parseInt0(get("cost"));
    const qty = parseInt0(get("qty"));
    const minStock = parseInt0(get("minStock"));
    const problems: string[] = [];
    if (!/^[A-Z0-9._/-]{2,40}$/.test(sku)) problems.push("SKU harus 2–40 huruf/angka");
    if (name.length < 2 || name.length > 160) problems.push("nama wajib (2–160 karakter)");
    if (category.length < 2 || category.length > 60) problems.push("kategori wajib");
    if (price === null || Number.isNaN(price)) problems.push("harga harus angka");
    if (qty === null || Number.isNaN(qty)) problems.push("stok harus angka ≥ 0");
    if (cost !== null && Number.isNaN(cost)) problems.push("modal harus angka");
    if (minStock !== null && Number.isNaN(minStock)) problems.push("minimum harus angka");
    if (seen.has(sku)) problems.push(`SKU sama dengan baris ${seen.get(sku)}`);
    if (problems.length > 0) {
      errors.push({ line, message: problems.join("; ") });
      continue;
    }
    seen.set(sku, line);
    rows.push({
      line,
      sku,
      name,
      category,
      price: price!,
      cost,
      qty: qty!,
      minStock,
      barcode: get("barcode").replace(/\s+/g, "") || null,
      unit: get("unit") || null,
    });
  }
  return { rows, errors };
}
