import { BellRingIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { ReminderActions, ReminderRequeue } from "@/components/admin/crm/crm-actions";
import { Forbidden } from "@/components/admin/forbidden";
import { PageHeader } from "@/components/admin/page-header";
import { Button } from "@/components/ui/button";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { PlateChip } from "@/components/ui/plate-chip";
import { StatusChip } from "@/components/ui/status-chip";
import { formatDateShort, wibDateKey } from "@/lib/date";
import { can } from "@/lib/rbac";
import { requireUser } from "@/lib/session";
import { cn } from "@/lib/utils";
import { listReminders } from "@/modules/crm/queries";
import { REMINDER_KIND_LABEL, REMINDER_STATUS_LABEL } from "@/modules/crm/service";

export const metadata: Metadata = { title: "Pengingat servis" };

const KINDS = ["PERIODIC", "FOLLOW_UP", "DECLINED_WORK"] as const;
type Kind = (typeof KINDS)[number];
type Props = { searchParams: Promise<{ tab?: string; jenis?: string }> };

export default async function RemindersPage({ searchParams }: Props) {
  const user = await requireUser("/admin/pengingat");
  if (!can(user.role, "wa.send")) return <Forbidden description="Pengingat servis untuk Pemilik dan Admin." />;
  const params = await searchParams;
  const history = params.tab === "riwayat";
  const kind = KINDS.includes(params.jenis as Kind) ? (params.jenis as Kind) : undefined;
  const rows = await listReminders(user, { status: history ? "DONE" : "QUEUED", kind });
  const today = wibDateKey(new Date());
  const href = (over: { tab?: string; jenis?: string }) => {
    const q = new URLSearchParams(Object.entries({ tab: history ? "riwayat" : undefined, jenis: kind, ...over }).filter((e): e is [string, string] => !!e[1]));
    const s = q.toString();
    return `/admin/pengingat${s ? `?${s}` : ""}`;
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Pengingat Servis"
        description="Dibuat otomatis tiap pagi. Kirim lewat WA, lalu tandai hasilnya."
        action={
          <Button asChild variant="outline">
            <Link href="/admin/kampanye">Kampanye WA</Link>
          </Button>
        }
      />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <nav aria-label="Tab" className="flex gap-1 rounded-md border bg-card p-0.5 text-sm">
          <Link href={href({ tab: undefined })} aria-current={!history ? "page" : undefined} className={tab(!history)}>
            Perlu dikirim
          </Link>
          <Link href={href({ tab: "riwayat" })} aria-current={history ? "page" : undefined} className={tab(history)}>
            Riwayat
          </Link>
        </nav>
        <nav aria-label="Jenis" className="flex flex-wrap gap-1.5">
          <Link href={href({ jenis: undefined })} className={chip(!kind)}>
            Semua
          </Link>
          {KINDS.map((k) => (
            <Link key={k} href={href({ jenis: k })} className={chip(kind === k)}>
              {REMINDER_KIND_LABEL[k]}
            </Link>
          ))}
        </nav>
      </div>
      {history && rows.length === 50 ? <p className="text-[12px] text-muted-foreground">Menampilkan 50 terbaru.</p> : null}
      {rows.length === 0 ? (
        <Empty className="border bg-card">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <BellRingIcon />
            </EmptyMedia>
            <EmptyTitle>{history ? "Belum ada riwayat" : "Semua pengingat sudah beres"}</EmptyTitle>
            <EmptyDescription>
              {history ? "Pengingat yang dikirim, dilewati, atau berujung booking tampil di sini." : "Pengingat baru muncul otomatis saat kendaraan mendekati jadwal servis, 3 hari setelah diambil, atau 30 hari setelah menolak pekerjaan."}
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <ul className="divide-y rounded-md border bg-card text-sm">
          {rows.map((r) => {
            const due = wibDateKey(r.dueDate);
            return (
              <li key={r.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3">
                <div className="min-w-0 basis-full sm:basis-0 sm:flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <PlateChip plate={r.vehicle.plate} />
                    <Link href={`/admin/pelanggan/${r.customer.id}`} className="font-medium hover:underline">
                      {r.customer.name}
                    </Link>
                  </div>
                  <p className="mt-1 text-[12px] text-muted-foreground tabular">
                    {REMINDER_KIND_LABEL[r.kind]} · {history ? (r.sentAt ? `dikirim ${formatDateShort(r.sentAt)}` : REMINDER_STATUS_LABEL[r.status]) : `jatuh tempo ${formatDateShort(r.dueDate)}`}
                    {r.note ? ` · ${r.note}` : ""}
                  </p>
                </div>
                {history ? (
                  <>
                    <StatusChip tone={r.status === "BOOKED" ? "ok" : r.status === "SENT" ? "info" : "neutral"}>{REMINDER_STATUS_LABEL[r.status]}</StatusChip>
                    <ReminderRequeue id={r.id} />
                  </>
                ) : (
                  <>
                    {due < today ? <StatusChip tone="attention">Lewat {formatDateShort(r.dueDate)}</StatusChip> : null}
                    {r.customer.waOptOut ? <StatusChip tone="neutral">Tidak mau WA</StatusChip> : <ReminderActions id={r.id} kind={r.kind} plate={r.vehicle.plate} />}
                  </>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function tab(active: boolean) {
  return cn("rounded px-3 py-1", active ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground");
}
function chip(active: boolean) {
  return cn("rounded-md border px-2.5 py-1 text-[13px]", active ? "border-foreground bg-foreground text-background" : "bg-card text-muted-foreground hover:text-foreground");
}
