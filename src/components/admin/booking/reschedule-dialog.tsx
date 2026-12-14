"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { PlateChip } from "@/components/ui/plate-chip";
import { Spinner } from "@/components/ui/spinner";
import { formatDateTime, wibDateKey } from "@/lib/date";
import { rescheduleBooking } from "@/modules/booking/actions";
import { DaySlotPicker } from "./day-slot-picker";
import { useDaySlots } from "./use-day-slots";

export function RescheduleDialog({
  booking,
  open,
  onOpenChange,
  onDone,
}: {
  booking: { id: string; code: string; plate: string; slotStart: Date };
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDone: () => void;
}) {
  const [date, setDate] = useState(() => wibDateKey(booking.slotStart));
  const [time, setTime] = useState("");
  const [pending, setPending] = useState(false);
  const slots = useDaySlots(date, { enabled: open, excludeBookingId: booking.id });
  const today = wibDateKey(new Date());

  async function save() {
    if (!time) return;
    setPending(true);
    const result = await rescheduleBooking({ id: booking.id, date, time });
    setPending(false);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    toast.success(`Booking ${result.data.code} dijadwal ulang.`);
    setTime("");
    onOpenChange(false);
    onDone();
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            Jadwal Ulang <PlateChip plate={booking.plate} />
          </DialogTitle>
          <DialogDescription>Sekarang: {formatDateTime(booking.slotStart)}. Setelah disimpan, kirim WA jadwal baru ke pelanggan.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <Field>
            <FieldLabel htmlFor={`tanggal-${booking.id}`}>Tanggal baru</FieldLabel>
            <Input
              id={`tanggal-${booking.id}`}
              type="date"
              min={today}
              value={date}
              onChange={(e) => {
                setDate(e.target.value);
                setTime("");
              }}
            />
          </Field>
          <DaySlotPicker state={slots} value={time} onChange={setTime} />
        </div>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">Batal</Button>
          </DialogClose>
          <Button onClick={save} disabled={!time || pending}>
            {pending ? <Spinner /> : null}
            Simpan Jadwal
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
