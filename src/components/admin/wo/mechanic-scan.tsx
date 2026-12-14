"use client";

import { ScanLineIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { pickPart, resolveWoCode } from "@/modules/workorder/actions";
import { CameraScanner } from "./camera-scanner";

/** Scan kartu QR WO → buka WO di mode mekanik. */
export function ScanWoButton() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [manual, setManual] = useState("");
  const [pending, startTransition] = useTransition();

  function resolve(text: string) {
    startTransition(async () => {
      const res = await resolveWoCode(text);
      if (!res.ok) toast.error(res.error);
      else {
        setOpen(false);
        router.push(`/admin/mekanik/wo/${res.data.id}`);
      }
    });
  }

  return (
    <>
      <Button size="lg" className="h-12 w-full text-base" onClick={() => setOpen(true)}>
        <ScanLineIcon aria-hidden /> Scan kartu WO
      </Button>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="bottom" className="max-h-[92svh] overflow-y-auto">
          <SheetHeader>
            <SheetTitle>Scan kartu WO</SheetTitle>
            <SheetDescription>Arahkan kamera ke QR di kartu yang tergantung di mobil.</SheetDescription>
          </SheetHeader>
          <div className="space-y-3 px-4 pb-6">
            {open ? <CameraScanner onResult={resolve} paused={pending} /> : null}
            <form
              className="flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (manual.trim()) resolve(manual);
              }}
            >
              <Input aria-label="Kode WO" placeholder="Atau ketik kode WO" className="h-11" value={manual} onChange={(e) => setManual(e.target.value)} />
              <Button type="submit" variant="outline" className="h-11" disabled={pending}>
                Buka
              </Button>
            </form>
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}

/** Ambil part: scan barcode, ditolak kalau tidak ada di estimasi yang disetujui (SPEC 7.4). */
export function PickPartButton({ workOrderId }: { workOrderId: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [manual, setManual] = useState("");
  const [pending, startTransition] = useTransition();
  const [last, setLast] = useState<{ ok: boolean; text: string } | null>(null);

  function pick(code: string) {
    startTransition(async () => {
      const res = await pickPart({ workOrderId, code });
      if (!res.ok) {
        setLast({ ok: false, text: res.error });
        toast.error(res.error);
      } else {
        setLast({ ok: true, text: `${res.data.name} dicatat diambil.` });
        toast.success(`${res.data.name} dicatat.`);
        setManual("");
        router.refresh();
      }
    });
  }

  return (
    <>
      <Button size="lg" variant="outline" className="h-12 w-full text-base" onClick={() => setOpen(true)}>
        <ScanLineIcon aria-hidden /> Ambil part
      </Button>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="bottom" className="max-h-[92svh] overflow-y-auto">
          <SheetHeader>
            <SheetTitle>Ambil part</SheetTitle>
            <SheetDescription>Scan barcode di kemasan part. Hanya part di estimasi yang disetujui.</SheetDescription>
          </SheetHeader>
          <div className="space-y-3 px-4 pb-6">
            {open ? <CameraScanner onResult={pick} paused={pending} /> : null}
            {last ? (
              <p role="status" className={last.ok ? "rounded-sm bg-ok-subtle px-3 py-2 text-sm text-ok" : "rounded-sm bg-urgent-subtle px-3 py-2 text-sm text-urgent"}>
                {last.text}
              </p>
            ) : null}
            <form
              className="flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (manual.trim()) pick(manual);
              }}
            >
              <Input aria-label="Kode part" placeholder="Atau ketik SKU/barcode" className="h-11" value={manual} onChange={(e) => setManual(e.target.value)} />
              <Button type="submit" variant="outline" className="h-11" disabled={pending}>
                Catat
              </Button>
            </form>
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}
