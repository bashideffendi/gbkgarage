"use client";

import { FileUpIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Spinner } from "@/components/ui/spinner";
import { importStockCsv, type ImportSummary } from "@/modules/catalog/actions";

/** Impor stok awal dari CSV (OWNER). Pratinjau dulu, baru terapkan. */
export function StockImportButton() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [csv, setCsv] = useState<string | null>(null);
  const [fileName, setFileName] = useState("");
  const [summary, setSummary] = useState<ImportSummary | null>(null);
  const [pending, start] = useTransition();

  async function onFile(file: File | undefined) {
    if (!file) return;
    if (file.size > 1_000_000) return toast.error("File maksimal 1 MB.");
    const text = await file.text();
    setCsv(text);
    setFileName(file.name);
    start(async () => {
      const res = await importStockCsv({ csv: text, apply: false });
      if (!res.ok) toast.error(res.error);
      else setSummary(res.data);
    });
  }

  function apply() {
    if (!csv) return;
    start(async () => {
      const res = await importStockCsv({ csv, apply: true });
      if (!res.ok) return void toast.error(res.error);
      if (!res.data.applied) return void setSummary(res.data);
      toast.success(`Impor selesai: ${res.data.create} produk baru, ${res.data.update} diperbarui.`);
      setOpen(false);
      setCsv(null);
      setSummary(null);
      router.refresh();
    });
  }

  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}>
        <FileUpIcon aria-hidden /> Impor CSV
      </Button>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
          <SheetHeader>
            <SheetTitle>Impor Stok Awal</SheetTitle>
            <SheetDescription>
              Kolom: <code>sku, nama, kategori, harga, stok</code> (wajib) dan <code>modal, minimum, barcode, satuan</code> (opsional). Pemisah koma atau titik koma. SKU yang sudah ada
              diperbarui, dan stoknya disetel ke angka di file.
            </SheetDescription>
          </SheetHeader>
          <div className="space-y-4 px-4">
            <label className="flex min-h-24 cursor-pointer flex-col items-center justify-center gap-1 rounded-md border border-dashed p-4 text-sm text-muted-foreground hover:border-foreground/40 focus-within:ring-3 focus-within:ring-ring/50">
              <FileUpIcon className="size-6" aria-hidden />
              {fileName || "Pilih file .csv"}
              <input type="file" accept=".csv,text/csv" className="sr-only" onChange={(e) => void onFile(e.target.files?.[0])} aria-label="Pilih file CSV" />
            </label>
            {pending && !summary ? (
              <p className="flex items-center gap-2 text-sm text-muted-foreground">
                <Spinner /> Memeriksa file…
              </p>
            ) : null}
            {summary ? (
              <div className="space-y-2 text-sm" aria-live="polite">
                <p>
                  <strong>{summary.create}</strong> produk baru · <strong>{summary.update}</strong> diperbarui · <strong>{summary.stockChanges}</strong> stok berubah
                </p>
                {summary.errors.length > 0 ? (
                  <div className="rounded-md bg-urgent-subtle p-3 text-urgent">
                    <p className="font-medium">{summary.errors.length} baris perlu diperbaiki. Belum ada yang disimpan.</p>
                    <ul className="mt-1 max-h-48 list-disc space-y-0.5 overflow-y-auto pl-5">
                      {summary.errors.slice(0, 50).map((e) => (
                        <li key={`${e.line}-${e.message}`}>
                          Baris {e.line}: {e.message}
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : (
                  <p className="text-muted-foreground">Semua baris valid. Perubahan stok tercatat sebagai penyesuaian di riwayat stok.</p>
                )}
              </div>
            ) : null}
          </div>
          <SheetFooter>
            <Button disabled={pending || !summary || summary.errors.length > 0} onClick={apply}>
              {pending && summary ? <Spinner /> : null} Terapkan Impor
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>
    </>
  );
}
