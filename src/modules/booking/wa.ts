import { absoluteUrl } from "@/config/site";
import { formatDateLong, formatTime } from "@/lib/date";
import { formatPlate } from "@/lib/plate";
import type { TemplateVars } from "@/lib/wa";
import { shortName } from "./service";

// Variabel template WA untuk booking (SPEC 8.2). Murni.

const WEEKDAY = new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", weekday: "long" });

/** "Senin, 15 Desember 2026" */
export function longDayDate(date: Date): string {
  return `${WEEKDAY.format(date)}, ${formatDateLong(date)}`;
}

export function bookingWaVars(b: {
  customerName: string;
  plate: string;
  slotStart: Date;
  token: string;
  cancelReason?: string | null;
}): TemplateVars {
  return {
    // Nama depan saja supaya sapaan tidak kaku ("Halo Budi").
    nama: shortName(b.customerName).split(" ")[0] ?? b.customerName,
    plat: formatPlate(b.plate),
    hari_tanggal: longDayDate(b.slotStart),
    jam: formatTime(b.slotStart),
    link: absoluteUrl(`/b/${b.token}`),
    link_booking: absoluteUrl("/booking"),
    alasan: b.cancelReason ?? "",
  };
}
