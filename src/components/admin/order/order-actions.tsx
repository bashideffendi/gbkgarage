"use client";

import { CheckIcon, CopyIcon, ExternalLinkIcon, MessageCircleIcon, PackageCheckIcon, TruckIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { WaSendDialog } from "@/components/admin/wa-send-dialog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import type { ActionResult } from "@/lib/action";
import type { WaTemplateKey } from "@/modules/notify/templates";
import { cancelOrder, completeOrder, markOrderReady, setOrderShipping, shipOrder } from "@/modules/order/admin-actions";

type Result = ActionResult<unknown>;

function useAct() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});
  function act(fn: () => Promise<Result>, success: string, after?: () => void) {
    start(async () => {
      const res = await fn();
      if (!res.ok) {
        setErrors(Object.fromEntries(Object.entries(res.fieldErrors ?? {}).map(([k, v]) => [k, v?.[0]])));
        toast.error(res.error);
        return;
      }
      setErrors({});
      toast.success(success);
      after?.();
      router.refresh();
    });
  }
  return { pending, act, errors };
}

/** Isi/ubah ongkir. Nominal rupiah bulat; nota pesanan terbit ulang. */
export function ShippingForm({ orderId, cost, courier, service, weightKg }: { orderId: string; cost: number | null; courier: string | null; service: string | null; weightKg: number }) {
  const { pending, act, errors } = useAct();
  const [value, setValue] = useState(cost === null ? "" : String(cost));
  const [c, setC] = useState(courier ?? "");
  const [s, setS] = useState(service ?? "");
  return (
    <form
      className="grid gap-3 sm:grid-cols-[1fr_1fr_1fr_auto] sm:items-end"
      onSubmit={(e) => {
        e.preventDefault();
        act(() => setOrderShipping({ orderId, cost: value.replace(/\D/g, ""), courier: c, courierService: s }), "Ongkir disimpan. Kirim WA cara bayar ke pelanggan.");
      }}
    >
      <Field data-invalid={!!errors.cost}>
        <FieldLabel htmlFor="ongkir">Ongkir (Rp)</FieldLabel>
        <Input id="ongkir" inputMode="numeric" value={value} onChange={(e) => setValue(e.target.value)} placeholder="18000" className="tabular" aria-invalid={!!errors.cost} />
        <FieldDescription>Berat {weightKg} kg</FieldDescription>
        <FieldError errors={errors.cost ? [{ message: errors.cost }] : []} />
      </Field>
      <Field>
        <FieldLabel htmlFor="kurir">Kurir</FieldLabel>
        <Input id="kurir" value={c} onChange={(e) => setC(e.target.value)} placeholder="jne" />
        <FieldDescription>&nbsp;</FieldDescription>
      </Field>
      <Field>
        <FieldLabel htmlFor="layanan">Layanan</FieldLabel>
        <Input id="layanan" value={s} onChange={(e) => setS(e.target.value)} placeholder="REG" />
        <FieldDescription>&nbsp;</FieldDescription>
      </Field>
      <Button type="submit" disabled={pending || value.trim() === ""} className="sm:mb-[26px]">
        {pending ? <Spinner /> : null}
        Simpan ongkir
      </Button>
    </form>
  );
}

/** Tombol langkah berikutnya sesuai status. */
export function OrderStepActions({
  orderId,
  status,
  fulfillment,
  trackingNumber,
  courier,
}: {
  orderId: string;
  status: string;
  fulfillment: "SHIP" | "PICKUP";
  trackingNumber: string | null;
  courier: string | null;
}) {
  const { pending, act, errors } = useAct();
  const [shipOpen, setShipOpen] = useState(false);
  const [resi, setResi] = useState(trackingNumber ?? "");
  const [kurir, setKurir] = useState(courier ?? "");
  const canShip = fulfillment === "SHIP" && (status === "PROCESSING" || status === "SHIPPED");
  return (
    <div className="flex flex-wrap gap-2">
      {canShip ? (
        <Button onClick={() => setShipOpen(true)} variant={status === "SHIPPED" ? "outline" : "default"}>
          <TruckIcon aria-hidden /> {status === "SHIPPED" ? "Ubah resi" : "Tandai dikirim"}
        </Button>
      ) : null}
      {fulfillment === "PICKUP" && status === "PROCESSING" ? (
        <Button disabled={pending} onClick={() => act(() => markOrderReady({ orderId }), "Pesanan siap diambil. Kirim WA ke pelanggan.")}>
          <PackageCheckIcon aria-hidden /> Tandai siap diambil
        </Button>
      ) : null}
      {status === "SHIPPED" || status === "READY_FOR_PICKUP" ? (
        <Button variant={status === "SHIPPED" ? "default" : "default"} disabled={pending} onClick={() => act(() => completeOrder({ orderId }), "Pesanan selesai.")}>
          <CheckIcon aria-hidden /> {status === "READY_FOR_PICKUP" ? "Sudah diambil" : "Tandai selesai"}
        </Button>
      ) : null}
      <Dialog open={shipOpen} onOpenChange={setShipOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Kirim pesanan</DialogTitle>
            <DialogDescription>Nomor resi tampil di halaman pesanan pelanggan dan di pesan WA.</DialogDescription>
          </DialogHeader>
          <form
            id="ship-form"
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              act(() => shipOrder({ orderId, trackingNumber: resi, courier: kurir }), "Pesanan ditandai dikirim. Kirim WA resi ke pelanggan.", () => setShipOpen(false));
            }}
          >
            <Field data-invalid={!!errors.trackingNumber}>
              <FieldLabel htmlFor="resi">Nomor resi</FieldLabel>
              <Input id="resi" value={resi} onChange={(e) => setResi(e.target.value)} autoComplete="off" className="font-mono uppercase" aria-invalid={!!errors.trackingNumber} />
              <FieldError errors={errors.trackingNumber ? [{ message: errors.trackingNumber }] : []} />
            </Field>
            <Field>
              <FieldLabel htmlFor="resi-kurir">Kurir</FieldLabel>
              <Input id="resi-kurir" value={kurir} onChange={(e) => setKurir(e.target.value)} placeholder="jne" />
            </Field>
          </form>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShipOpen(false)}>
              Kembali
            </Button>
            <Button type="submit" form="ship-form" disabled={pending}>
              {pending ? <Spinner /> : null}
              Simpan resi
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export function CancelOrderButton({ orderId, code, paid }: { orderId: string; code: string; paid: boolean }) {
  const { pending, act } = useAct();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  return (
    <>
      <Button variant="ghost" className="text-destructive" onClick={() => setOpen(true)}>
        Batalkan pesanan
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Batalkan {code}?</DialogTitle>
            <DialogDescription>
              {paid ? "Nota dibatalkan, uang yang sudah diterima dicatat sebagai pengembalian dana, dan barang kembali ke stok." : "Stok yang ditahan dilepas dan nota pesanan dibatalkan."}
            </DialogDescription>
          </DialogHeader>
          <Textarea aria-label="Alasan pembatalan" placeholder="Alasan (wajib)" value={reason} onChange={(e) => setReason(e.target.value)} rows={2} />
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Kembali
            </Button>
            <Button variant="destructive" disabled={pending} onClick={() => act(() => cancelOrder({ orderId, reason }), "Pesanan dibatalkan.", () => setOpen(false))}>
              Batalkan
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

const WA_TITLE: Partial<Record<WaTemplateKey, string>> = {
  order_payment_ready: "WA cara bayar",
  order_shipped: "WA resi",
  order_ready_pickup: "WA siap diambil",
  payment_rejected: "WA bukti ditolak",
};

export function OrderShareActions({ orderId, token, waKeys }: { orderId: string; token: string; waKeys: WaTemplateKey[] }) {
  const router = useRouter();
  const [wa, setWa] = useState<WaTemplateKey | null>(null);
  async function copy() {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/o/${token}`);
      toast.success("Link pesanan tersalin.");
    } catch {
      toast.error("Link gagal disalin.");
    }
  }
  return (
    <div className="flex flex-wrap gap-2">
      {waKeys.map((k) => (
        <Button key={k} variant="outline" size="sm" onClick={() => setWa(k)}>
          <MessageCircleIcon aria-hidden /> {WA_TITLE[k] ?? "Kirim WA"}
        </Button>
      ))}
      <Button variant="outline" size="sm" onClick={copy}>
        <CopyIcon aria-hidden /> Salin link pelanggan
      </Button>
      <Button variant="outline" size="sm" asChild>
        <a href={`/o/${token}`} target="_blank" rel="noopener noreferrer">
          <ExternalLinkIcon aria-hidden /> Halaman pelanggan
        </a>
      </Button>
      <WaSendDialog
        target={wa ? { templateKey: wa, entity: "order", entityId: orderId } : null}
        title={wa ? (WA_TITLE[wa] ?? "Kirim WA") : "Kirim WA"}
        open={wa !== null}
        onOpenChange={(o) => !o && setWa(null)}
        onSent={() => router.refresh()}
      />
    </div>
  );
}
