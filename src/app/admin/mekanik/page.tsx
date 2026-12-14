import { ChevronRightIcon, ClipboardListIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { SelfCard } from "@/components/admin/hr/self-attendance";
import { ScanWoButton } from "@/components/admin/wo/mechanic-scan";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { PlateChip } from "@/components/ui/plate-chip";
import { StatusChip } from "@/components/ui/status-chip";
import { requireUser } from "@/lib/session";
import { getSelfAttendance } from "@/modules/hr/queries";
import { listMyTasks } from "@/modules/workorder/queries";
import { WO_STATUS_LABEL, WO_STATUS_TONE, sinceLabel } from "@/modules/workorder/service";
import { WoBoardPoll } from "@/components/admin/wo/wo-board-poll";

export const metadata: Metadata = { title: "Mode mekanik" };

export default async function MechanicHome() {
  const user = await requireUser("/admin/mekanik");
  const [tasks, self] = await Promise.all([listMyTasks(user), getSelfAttendance(user)]);
  const now = new Date();

  return (
    <div className="mx-auto max-w-md space-y-5">
      <WoBoardPoll />
      <div>
        <h1 className="text-xl font-semibold tracking-tight">Tugas saya</h1>
        <p className="text-sm text-muted-foreground">Halo {user.name.split(" ")[0]}, ini WO yang ditugaskan ke kamu.</p>
      </div>
      {self ? <SelfCard self={self} compact /> : null}
      <ScanWoButton />
      {tasks.length === 0 ? (
        <Empty className="border">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <ClipboardListIcon />
            </EmptyMedia>
            <EmptyTitle>Belum ada tugas</EmptyTitle>
            <EmptyDescription>Admin akan menugaskan WO ke kamu. Kamu juga bisa scan kartu WO di mobil.</EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <ul className="space-y-2">
          {tasks.map((t) => (
            <li key={t.id}>
              <Link href={`/admin/mekanik/wo/${t.id}`} className="flex min-h-16 items-center gap-3 rounded-md border bg-card px-4 py-3 active:bg-muted">
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <PlateChip plate={t.vehicle.plate} />
                    <StatusChip tone={WO_STATUS_TONE[t.status]}>{WO_STATUS_LABEL[t.status]}</StatusChip>
                  </div>
                  <p className="line-clamp-1 text-sm">{t.complaint}</p>
                  <p className="text-[12px] text-muted-foreground">
                    {t.code} · {sinceLabel(t.statusAt, now)}
                  </p>
                </div>
                <ChevronRightIcon className="size-5 shrink-0 text-muted-foreground" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
