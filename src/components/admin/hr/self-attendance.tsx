import { ClockButtons } from "@/components/admin/hr/hr-forms";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { formatDuration, formatTime } from "@/lib/date";
import { cn } from "@/lib/utils";
import type { getSelfAttendance } from "@/modules/hr/queries";
import { ATTENDANCE_STATUS_LABEL, workedMinutes } from "@/modules/hr/service";

/** Kartu absen diri sendiri (Tim & Mode mekanik). */
export function SelfCard({ self, compact }: { self: Awaited<ReturnType<typeof getSelfAttendance>>; compact?: boolean }) {
  if (!self) {
    return (
      <Empty className="border bg-card">
        <EmptyHeader>
          <EmptyTitle>Akunmu belum terhubung ke data karyawan</EmptyTitle>
          <EmptyDescription>Minta Pemilik menghubungkan akunmu di menu Tim → Karyawan, supaya kamu bisa absen dari HP.</EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }
  const t = self.today;
  const minutes = workedMinutes(t?.checkIn ?? null, t?.checkOut ?? null);
  return (
    <section aria-label="Absen saya" className={cn("flex flex-wrap items-center justify-between gap-3 rounded-md border bg-card", compact ? "p-3" : "p-5")}>
      <div>
        <p className="text-[13px] text-muted-foreground">Absen saya hari ini</p>
        <p className="font-medium tabular">
          {t?.checkIn ? `Masuk ${formatTime(t.checkIn)}` : t && t.status !== "PRESENT" ? ATTENDANCE_STATUS_LABEL[t.status] : "Belum absen"}
          {t?.checkOut ? ` · Pulang ${formatTime(t.checkOut)}` : ""}
        </p>
        {minutes !== null ? <p className="text-[12px] text-muted-foreground">{formatDuration(minutes)} bekerja</p> : null}
      </div>
      {t && t.status !== "PRESENT" ? null : <ClockButtons checkedIn={!!t?.checkIn} checkedOut={!!t?.checkOut} />}
    </section>
  );
}
