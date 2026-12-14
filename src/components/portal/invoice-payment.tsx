"use client";

import { CheckIcon, ImageUpIcon, LoaderIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { uploadPhoto } from "@/components/admin/wo/photo-uploader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatRupiah } from "@/lib/money";
import { cn } from "@/lib/utils";
import { submitPaymentProof } from "@/modules/invoice/actions";

/** Unggah bukti transfer/QRIS dari /s/ (SPEC 7.3). Foto dikompres ke WebP di browser sebelum diunggah. */
export function ProofForm({ token, invoiceId, maxAmount, portal = "s" }: { token: string; invoiceId: string; maxAmount: number; portal?: "s" | "o" }) {
  const router = useRouter();
  const [method, setMethod] = useState<"TRANSFER" | "QRIS">("TRANSFER");
  const [amount, setAmount] = useState(String(maxAmount));
  const [payerName, setPayerName] = useState("");
  const [website, setWebsite] = useState("");
  const [mediaId, setMediaId] = useState<string | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});
  const [pending, start] = useTransition();
  const [sent, setSent] = useState(false);

  async function onFile(file: File | undefined) {
    if (!file) return;
    setUploading(true);
    setPreview(URL.createObjectURL(file));
    setMediaId(null);
    try {
      setMediaId(await uploadPhoto(file, { kind: "PROOF", token, portal }));
      setErrors((e) => ({ ...e, mediaId: undefined }));
    } catch (error) {
      setPreview(null);
      toast.error(error instanceof Error ? error.message : "Upload gagal. Coba lagi.");
    } finally {
      setUploading(false);
    }
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!mediaId) {
      setErrors({ mediaId: "Unggah foto bukti bayar dulu." });
      return;
    }
    start(async () => {
      const res = await submitPaymentProof({ portal, token, invoiceId, mediaId, method, amount, payerName, website });
      if (!res.ok) {
        setErrors(Object.fromEntries(Object.entries(res.fieldErrors ?? {}).map(([k, v]) => [k, v?.[0]])));
        toast.error(res.error);
        return;
      }
      setSent(true);
      toast.success("Bukti terkirim. Bengkel akan memeriksanya segera.");
      router.refresh();
    });
  }

  if (sent) {
    return (
      <p className="flex items-center gap-2 rounded-md bg-ok-subtle px-4 py-3 text-sm text-ok">
        <CheckIcon className="size-4" aria-hidden /> Bukti terkirim dan sedang diperiksa. Halaman ini akan diperbarui otomatis.
      </p>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-4 rounded-md border bg-card p-4" noValidate>
      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">Cara bayar</legend>
        <div className="grid grid-cols-2 gap-2">
          {(["TRANSFER", "QRIS"] as const).map((m) => (
            <label
              key={m}
              className={cn(
                "flex h-11 cursor-pointer items-center justify-center rounded-md border text-sm transition-colors has-focus-visible:ring-3 has-focus-visible:ring-ring/50",
                method === m ? "border-primary bg-primary/5 font-medium" : "hover:bg-muted",
              )}
            >
              <input type="radio" name="method" value={m} checked={method === m} onChange={() => setMethod(m)} className="sr-only" />
              {m === "TRANSFER" ? "Transfer bank" : "QRIS"}
            </label>
          ))}
        </div>
      </fieldset>

      <div className="space-y-1.5">
        <span className="text-sm font-medium">Foto bukti bayar</span>
        <label
          className={cn(
            "flex min-h-28 cursor-pointer flex-col items-center justify-center gap-1 overflow-hidden rounded-md border border-dashed p-3 text-center text-sm text-muted-foreground hover:border-foreground/40 focus-within:ring-3 focus-within:ring-ring/50",
            errors.mediaId && "border-destructive",
          )}
        >
          {preview ? (
            // eslint-disable-next-line @next/next/no-img-element -- pratinjau lokal (blob:)
            <img src={preview} alt="Pratinjau bukti bayar" className={cn("max-h-48 rounded-sm object-contain", uploading && "opacity-60")} />
          ) : (
            <ImageUpIcon className="size-6" aria-hidden />
          )}
          {uploading ? (
            <span className="inline-flex items-center gap-1">
              <LoaderIcon className="size-4 animate-spin" aria-hidden /> Mengunggah…
            </span>
          ) : (
            <span>{preview ? "Ganti foto" : "Pilih screenshot atau foto struk"}</span>
          )}
          <input type="file" accept="image/*" className="sr-only" onChange={(e) => void onFile(e.target.files?.[0])} aria-label="Pilih foto bukti bayar" />
        </label>
        {errors.mediaId ? <p className="text-[13px] text-destructive">{errors.mediaId}</p> : null}
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="proof-amount">Jumlah yang dibayar</Label>
          <Input id="proof-amount" inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value)} readOnly={portal === "o"} aria-invalid={!!errors.amount} className="h-11 tabular" />
          <p className="text-[12px] text-muted-foreground">{portal === "o" ? "Pesanan dibayar penuh sekali." : `Sisa tagihan ${formatRupiah(maxAmount)}`}</p>
          {errors.amount ? <p className="text-[13px] text-destructive">{errors.amount}</p> : null}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="proof-name">Nama pengirim</Label>
          <Input id="proof-name" value={payerName} onChange={(e) => setPayerName(e.target.value)} autoComplete="name" aria-invalid={!!errors.payerName} className="h-11" />
          {errors.payerName ? <p className="text-[13px] text-destructive">{errors.payerName}</p> : null}
        </div>
      </div>
      <div className="hidden" aria-hidden>
        <label>
          Website
          <input tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} />
        </label>
      </div>
      <Button type="submit" className="h-11 w-full sm:w-auto" disabled={pending || uploading}>
        {pending ? <LoaderIcon className="animate-spin" aria-hidden /> : null}
        Kirim bukti bayar
      </Button>
    </form>
  );
}
