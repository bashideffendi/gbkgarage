// Logika murni tugas harian (SPEC 9).

export type DailySummary = {
  bookingsToday: number;
  pendingBookings: number;
  bookingsTomorrow: number;
  lowStock: number;
  /** Pengingat WA yang antre (servis berkala, tindak lanjut, pekerjaan tertunda). */
  remindersQueued?: number;
};

/** Kalimat ringkasan pagi untuk push. Tanpa nominal/nomor HP (SPEC 8.1). Null kalau tidak ada yang perlu dilaporkan. */
export function morningSummaryText(s: DailySummary): string | null {
  const parts: string[] = [];
  if (s.bookingsToday > 0) parts.push(`${s.bookingsToday} booking hari ini`);
  if (s.pendingBookings > 0) parts.push(`${s.pendingBookings} booking menunggu konfirmasi`);
  if (s.bookingsTomorrow > 0) parts.push(`${s.bookingsTomorrow} booking besok perlu diingatkan`);
  if (s.remindersQueued) parts.push(`${s.remindersQueued} pengingat servis perlu dikirim`);
  if (s.lowStock > 0) parts.push(`${s.lowStock} part di bawah stok minimum`);
  if (parts.length === 0) return null;
  const text = parts.join(", ");
  return text.charAt(0).toUpperCase() + text.slice(1) + ".";
}
