"use client";

import { CalendarClockIcon, CarFrontIcon, CheckIcon, CopyIcon, MessageCircleIcon, MoreHorizontalIcon, UserXIcon, XIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Spinner } from "@/components/ui/spinner";
import { cancelBooking, confirmBooking, markNoShow } from "@/modules/booking/actions";
import { useOpenBookingWa, useOpenCheckIn } from "./booking-wa-provider";
import { CancelDialog } from "./cancel-dialog";
import { RescheduleDialog } from "./reschedule-dialog";

export type BookingActionTarget = {
  id: string;
  code: string;
  token: string;
  status: "PENDING" | "CONFIRMED" | "CHECKED_IN" | "CANCELLED" | "NO_SHOW";
  slotStart: Date;
  plate: string;
  waSent: string[];
  customerName: string;
  complaint: string | null;
};

export function BookingActions({ booking, now }: { booking: BookingActionTarget; now: Date }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const openWa = useOpenBookingWa();
  const openCheckIn = useOpenCheckIn();
  const setWa = (templateKey: "booking_confirmed" | "booking_rescheduled" | "booking_cancelled" | "booking_reminder") =>
    openWa({ bookingId: booking.id, templateKey });
  const [rescheduleOpen, setRescheduleOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);

  const active = booking.status === "PENDING" || booking.status === "CONFIRMED";
  const past = now.getTime() >= booking.slotStart.getTime();
  const confirmedWaSent = booking.waSent.includes("booking_confirmed");
  // Check-in dibuka mulai 2 jam sebelum slot (mobil sering datang lebih awal).
  const canCheckIn = !!openCheckIn && active && now.getTime() >= booking.slotStart.getTime() - 2 * 3600_000;
  const checkIn = () =>
    openCheckIn?.({ bookingId: booking.id, code: booking.code, plate: booking.plate, customerName: booking.customerName, complaint: booking.complaint ?? "" });

  function confirm() {
    startTransition(async () => {
      const result = await confirmBooking({ id: booking.id });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(`Booking ${result.data.code} dikonfirmasi.`, {
        action: { label: "Kirim WA", onClick: () => setWa("booking_confirmed") },
      });
      router.refresh();
    });
  }

  function noShow() {
    startTransition(async () => {
      const result = await markNoShow({ id: booking.id });
      if (!result.ok) toast.error(result.error);
      else {
        toast.success(`Booking ${result.data.code} ditandai tidak datang.`);
        router.refresh();
      }
    });
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/b/${booking.token}`);
      toast.success("Link booking tersalin.");
    } catch {
      toast.error("Link gagal disalin.");
    }
  }

  return (
    <div className="flex shrink-0 items-center gap-1.5">
      {canCheckIn ? (
        <Button size="sm" onClick={checkIn}>
          <CarFrontIcon aria-hidden />
          Check-in
        </Button>
      ) : booking.status === "PENDING" ? (
        <Button size="sm" variant="outline" onClick={confirm} disabled={pending}>
          {pending ? <Spinner /> : <CheckIcon aria-hidden />}
          Konfirmasi
        </Button>
      ) : booking.status === "CONFIRMED" && !confirmedWaSent ? (
        <Button size="sm" variant="outline" onClick={() => setWa("booking_confirmed")}>
          <MessageCircleIcon aria-hidden />
          Kirim WA
        </Button>
      ) : null}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button size="icon-sm" variant="ghost" aria-label={`Aksi lain untuk ${booking.code}`}>
            <MoreHorizontalIcon aria-hidden />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
          {booking.status === "CONFIRMED" ? (
            <DropdownMenuItem onSelect={() => setWa("booking_confirmed")}>
              <MessageCircleIcon aria-hidden /> WA konfirmasi{confirmedWaSent ? " (lagi)" : ""}
            </DropdownMenuItem>
          ) : null}
          {booking.status === "CONFIRMED" && !past ? (
            <DropdownMenuItem onSelect={() => setWa("booking_reminder")}>
              <MessageCircleIcon aria-hidden /> WA pengingat
            </DropdownMenuItem>
          ) : null}
          {booking.status === "CANCELLED" ? (
            <DropdownMenuItem onSelect={() => setWa("booking_cancelled")}>
              <MessageCircleIcon aria-hidden /> WA pembatalan
            </DropdownMenuItem>
          ) : null}
          <DropdownMenuItem onSelect={copyLink}>
            <CopyIcon aria-hidden /> Salin link booking
          </DropdownMenuItem>
          {active ? (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={() => setRescheduleOpen(true)}>
                <CalendarClockIcon aria-hidden /> Jadwal ulang
              </DropdownMenuItem>
              {booking.status === "CONFIRMED" && past ? (
                <DropdownMenuItem onSelect={noShow}>
                  <UserXIcon aria-hidden /> Tandai tidak datang
                </DropdownMenuItem>
              ) : null}
              <DropdownMenuItem variant="destructive" onSelect={() => setCancelOpen(true)}>
                <XIcon aria-hidden /> Batalkan
              </DropdownMenuItem>
            </>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>

      <RescheduleDialog
        booking={booking}
        open={rescheduleOpen}
        onOpenChange={setRescheduleOpen}
        onDone={() => {
          router.refresh();
          setWa("booking_rescheduled");
        }}
      />
      <CancelDialog
        code={booking.code}
        open={cancelOpen}
        onOpenChange={setCancelOpen}
        onConfirm={async (reason) => {
          const result = await cancelBooking({ id: booking.id, reason });
          if (!result.ok) {
            toast.error(result.error);
            return false;
          }
          toast.success(`Booking ${result.data.code} dibatalkan.`, {
            action: { label: "Kirim WA", onClick: () => setWa("booking_cancelled") },
          });
          router.refresh();
          return true;
        }}
      />
    </div>
  );
}
