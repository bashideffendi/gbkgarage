"use client";

import { CheckIcon, XIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { NativeSelect } from "@/components/ui/native-select";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { formatRupiah } from "@/lib/money";
import { verifyPayment } from "@/modules/invoice/actions";
import type { AccountOption } from "./invoice-editor";

/** Terima atau tolak satu bukti bayar. Foto bisa diperbesar. */
export function ProofReview({
  paymentId,
  amount,
  method,
  proof,
  accounts,
}: {
  paymentId: string;
  amount: number;
  method: "CASH" | "TRANSFER" | "QRIS";
  proof: { full: string; thumb: string } | null;
  accounts: AccountOption[];
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [zoom, setZoom] = useState(false);
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  const banks = accounts.filter((a) => (method === "CASH" ? a.kind === "CASH" : a.kind === "BANK"));
  const [accountId, setAccountId] = useState(banks[0]?.id ?? "");

  function send(accept: boolean) {
    start(async () => {
      const res = await verifyPayment({ paymentId, accept, accountId: accountId || undefined, reason });
      if (!res.ok) toast.error(res.error);
      else {
        toast.success(accept ? `${formatRupiah(amount)} diterima.` : "Bukti ditolak. Pelanggan melihat alasannya di link servis.");
        setRejecting(false);
        router.refresh();
      }
    });
  }

  return (
    <div className="flex flex-wrap items-start gap-3">
      {proof ? (
        <button type="button" onClick={() => setZoom(true)} className="size-24 shrink-0 overflow-hidden rounded-md border bg-muted" aria-label="Perbesar bukti bayar">
          {/* eslint-disable-next-line @next/next/no-img-element -- foto bukti dari bucket */}
          <img src={proof.thumb} alt="" className="size-full object-cover" />
        </button>
      ) : (
        <div className="grid size-24 shrink-0 place-items-center rounded-md border border-dashed text-[12px] text-muted-foreground">Tanpa foto</div>
      )}
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        {banks.length > 1 ? (
          <NativeSelect aria-label="Masuk ke akun" value={accountId} onChange={(e) => setAccountId(e.target.value)} className="max-w-60">
            {banks.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </NativeSelect>
        ) : null}
        <div className="flex flex-wrap gap-2">
          <Button disabled={pending} onClick={() => send(true)}>
            {pending ? <Spinner /> : <CheckIcon aria-hidden />} Terima {formatRupiah(amount)}
          </Button>
          <Button variant="outline" disabled={pending} onClick={() => setRejecting(true)}>
            <XIcon aria-hidden /> Tolak
          </Button>
        </div>
      </div>
      <Dialog open={zoom} onOpenChange={setZoom}>
        <DialogContent className="max-w-2xl p-2 sm:p-3">
          <DialogHeader className="sr-only">
            <DialogTitle>Bukti Bayar</DialogTitle>
            <DialogDescription>Foto bukti bayar dari pelanggan.</DialogDescription>
          </DialogHeader>
          {/* eslint-disable-next-line @next/next/no-img-element -- foto bukti dari bucket */}
          {proof ? <img src={proof.full} alt="Bukti bayar" className="max-h-[80svh] w-full rounded-sm object-contain" /> : null}
        </DialogContent>
      </Dialog>
      <Dialog open={rejecting} onOpenChange={setRejecting}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Tolak Bukti Bayar?</DialogTitle>
            <DialogDescription>Alasan ini tampil di halaman pelanggan, jadi tulis dengan jelas.</DialogDescription>
          </DialogHeader>
          <Textarea aria-label="Alasan penolakan" placeholder="Mis. nominal di bukti tidak terbaca" value={reason} onChange={(e) => setReason(e.target.value)} rows={2} />
          <DialogFooter>
            <Button variant="outline" onClick={() => setRejecting(false)}>
              Kembali
            </Button>
            <Button variant="destructive" disabled={pending || reason.trim().length < 3} onClick={() => send(false)}>
              Tolak Bukti
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
