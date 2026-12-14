import { CalendarDaysIcon, ContactIcon, HandCoinsIcon, PrinterIcon, WalletIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { AdvanceDialog, AttendanceDialog, DeletePayrollButton, DraftPayrollButton, EmployeeDialog, PayPayrollDialog, PayrollBonusDialog } from "@/components/admin/hr/hr-forms";
import { PageHeader } from "@/components/admin/page-header";
import { SelfCard } from "@/components/admin/hr/self-attendance";
import { Button } from "@/components/ui/button";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Input } from "@/components/ui/input";
import { StatusChip } from "@/components/ui/status-chip";
import { formatDateLong, formatDateShort, formatDuration, formatTime, wibDateKey } from "@/lib/date";
import { formatPhone } from "@/lib/phone";
import { formatRupiah } from "@/lib/money";
import { can } from "@/lib/rbac";
import { requireUser } from "@/lib/session";
import { cn } from "@/lib/utils";
import { isDateKey, monthLabel, monthStart } from "@/modules/finance/service";
import { attendanceSummary, getSelfAttendance, listActiveAccounts, listAdvances, listAttendanceDay, listEmployees, listLinkableUsers, listPayrolls } from "@/modules/hr/queries";
import { ATTENDANCE_STATUS_LABEL, ATTENDANCE_TONE, bpsToPercent, workedMinutes } from "@/modules/hr/service";

export const metadata: Metadata = { title: "Tim" };

type Tab = "absensi" | "karyawan" | "kasbon" | "gaji";
type Props = { searchParams: Promise<{ t?: string; tanggal?: string; bulan?: string }> };

const hhmm = (d: Date | null) => (d ? formatTime(d).replace(".", ":") : "");

export default async function TeamPage({ searchParams }: Props) {
  const user = await requireUser("/admin/tim");
  const params = await searchParams;
  const canManage = can(user.role, "hr.attendance");
  const canPay = can(user.role, "hr.payroll");
  const today = wibDateKey(new Date());
  const self = await getSelfAttendance(user);

  if (!canManage) {
    // MEKANIK: hanya kartu absen diri sendiri.
    return (
      <div className="space-y-5">
        <PageHeader title="Absensi" description={formatDateLong(new Date())} />
        <SelfCard self={self} />
      </div>
    );
  }

  const tabs: Array<{ key: Tab; label: string; icon: React.ReactNode }> = [
    { key: "absensi", label: "Absensi", icon: <CalendarDaysIcon aria-hidden className="size-4" /> },
    { key: "karyawan", label: "Karyawan", icon: <ContactIcon aria-hidden className="size-4" /> },
    ...(canPay
      ? ([
          { key: "kasbon", label: "Kasbon", icon: <HandCoinsIcon aria-hidden className="size-4" /> },
          { key: "gaji", label: "Gaji", icon: <WalletIcon aria-hidden className="size-4" /> },
        ] as const)
      : []),
  ];
  const tab: Tab = tabs.some((t) => t.key === params.t) ? (params.t as Tab) : "absensi";

  return (
    <div className="space-y-5">
      <PageHeader title="Tim" description="Absensi, data karyawan, kasbon, dan gaji." />
      {self ? <SelfCard self={self} compact /> : null}
      <nav aria-label="Tab" className="flex w-fit flex-wrap gap-1 rounded-md border bg-card p-0.5 text-sm">
        {tabs.map((t) => (
          <Link key={t.key} href={`/admin/tim?t=${t.key}`} aria-current={tab === t.key ? "page" : undefined} className={cn("inline-flex items-center gap-1.5 rounded px-3 py-1", tab === t.key ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground")}>
            {t.icon}
            {t.label}
          </Link>
        ))}
      </nav>
      {tab === "absensi" ? <AttendanceTab user={user} date={isDateKey(params.tanggal) && params.tanggal <= today ? params.tanggal : today} today={today} /> : null}
      {tab === "karyawan" ? <EmployeesTab user={user} today={today} canPay={canPay} /> : null}
      {tab === "kasbon" && canPay ? <AdvancesTab user={user} today={today} /> : null}
      {tab === "gaji" && canPay ? <PayrollTab user={user} month={/^\d{4}-\d{2}$/.test(params.bulan ?? "") ? `${params.bulan}-01` : monthStart(today)} today={today} /> : null}
    </div>
  );
}

type User = Awaited<ReturnType<typeof requireUser>>;

async function AttendanceTab({ user, date, today }: { user: User; date: string; today: string }) {
  const [rows, summary] = await Promise.all([listAttendanceDay(user, date), attendanceSummary(user, monthStart(date))]);
  const count = (id: string, s: string) => summary.find((x) => x.employeeId === id && x.status === s)?.n ?? 0;
  return (
    <div className="space-y-3">
      <form method="get" className="flex flex-wrap items-end gap-2">
        <input type="hidden" name="t" value="absensi" />
        <label className="text-sm">
          <span className="mb-1 block text-[12px] text-muted-foreground">Tanggal</span>
          <Input type="date" name="tanggal" defaultValue={date} max={today} className="w-44" />
        </label>
        <Button type="submit" variant="outline">
          Tampilkan
        </Button>
        <p className="ml-auto text-sm text-muted-foreground">{formatDateLong(new Date(`${date}T05:00:00Z`))}</p>
      </form>
      {rows.length === 0 ? (
        <Empty className="border bg-card">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <ContactIcon />
            </EmptyMedia>
            <EmptyTitle>Belum ada karyawan</EmptyTitle>
            <EmptyDescription>Tambahkan karyawan di tab Karyawan, lalu hubungkan akun loginnya supaya bisa absen dari HP.</EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <ul className="divide-y rounded-md border bg-card text-sm">
          {rows.map((e) => {
            const r = e.record;
            const minutes = workedMinutes(r?.checkIn ?? null, r?.checkOut ?? null);
            return (
              <li key={e.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5">
                <span className="min-w-0 basis-full sm:basis-0 sm:flex-1">
                  <span className="font-medium">{e.name}</span>
                  <span className="ml-2 text-[12px] text-muted-foreground">{e.position}</span>
                  <span className="block text-[12px] text-muted-foreground tabular">
                    Bulan ini: {count(e.id, "PRESENT")} hadir · {count(e.id, "SICK") + count(e.id, "LEAVE")} sakit/cuti · {count(e.id, "ABSENT")} tidak hadir
                  </span>
                </span>
                <span className="tabular text-muted-foreground">
                  {r?.checkIn ? formatTime(r.checkIn) : "—"} – {r?.checkOut ? formatTime(r.checkOut) : "—"}
                  {minutes !== null && r?.checkOut ? ` · ${formatDuration(minutes)}` : ""}
                </span>
                {r ? <StatusChip tone={ATTENDANCE_TONE[r.status]}>{ATTENDANCE_STATUS_LABEL[r.status]}</StatusChip> : <StatusChip tone="neutral">Belum absen</StatusChip>}
                <AttendanceDialog employee={{ id: e.id, name: e.name }} date={date} record={r ? { status: r.status, checkIn: hhmm(r.checkIn), checkOut: hhmm(r.checkOut), note: r.note } : null} />
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

async function EmployeesTab({ user, today, canPay }: { user: User; today: string; canPay: boolean }) {
  const [rows, users] = await Promise.all([listEmployees(user), canPay ? listLinkableUsers(user) : Promise.resolve([])]);
  const userOpts = users.map((u) => ({ id: u.id, name: u.name, role: u.role, taken: !!u.employee }));
  return (
    <div className="space-y-3">
      {canPay ? (
        <div className="flex justify-end">
          <EmployeeDialog users={userOpts} today={today} />
        </div>
      ) : null}
      {rows.length === 0 ? (
        <p className="rounded-md border bg-card px-4 py-8 text-center text-sm text-muted-foreground">Belum ada karyawan.{canPay ? " Tekan Tambah karyawan." : " Minta Pemilik menambahkan data karyawan."}</p>
      ) : (
        <ul className="divide-y rounded-md border bg-card text-sm">
          {rows.map((e) => (
            <li key={e.id} className={cn("flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3", !e.active && "opacity-60")}>
              <span className="min-w-0 basis-full sm:basis-0 sm:flex-1">
                <span className="font-medium">{e.name}</span>
                {!e.active ? <StatusChip tone="neutral" className="ml-2">Tidak aktif</StatusChip> : null}
                <span className="block text-[12px] text-muted-foreground">
                  {e.position} · sejak {formatDateShort(e.joinedAt)}
                  {e.phone ? ` · ${formatPhone(e.phone)}` : ""}
                  {e.user ? ` · akun ${e.user.name}` : " · tanpa akun"}
                </span>
              </span>
              {canPay && e.baseSalary !== null ? (
                <span className="text-[13px] tabular text-muted-foreground">
                  {formatRupiah(e.baseSalary)}/bln · komisi {bpsToPercent(e.commissionBps ?? 0)}
                </span>
              ) : null}
              {canPay && e.baseSalary !== null ? (
                <EmployeeDialog
                  users={userOpts}
                  today={today}
                  employee={{ id: e.id, name: e.name, phone: e.phone ?? "", position: e.position, userId: e.userId ?? "", baseSalary: String(e.baseSalary), commissionPct: String((e.commissionBps ?? 0) / 100).replace(".", ","), joinedAt: wibDateKey(e.joinedAt), active: e.active }}
                />
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

async function AdvancesTab({ user, today }: { user: User; today: string }) {
  const [rows, employees, accounts] = await Promise.all([listAdvances(user), listEmployees(user), listActiveAccounts(user)]);
  const open = rows.filter((r) => !r.payrollId).reduce((s, r) => s + r.amount, 0);
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">
          Belum terpotong: <span className="font-medium text-foreground tabular">{formatRupiah(open)}</span>
        </p>
        <AdvanceDialog employees={employees.filter((e) => e.active).map((e) => ({ id: e.id, name: e.name }))} accounts={accounts} today={today} />
      </div>
      {rows.length === 0 ? (
        <p className="rounded-md border bg-card px-4 py-8 text-center text-sm text-muted-foreground">Belum ada kasbon. Kasbon memotong gaji di penggajian berikutnya.</p>
      ) : (
        <ul className="divide-y rounded-md border bg-card text-sm">
          {rows.map((a) => (
            <li key={a.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5">
              <span className="min-w-0 flex-1">
                <span className="font-medium">{a.employee.name}</span>
                <span className="block text-[12px] text-muted-foreground">
                  {formatDateShort(a.date)}
                  {a.note ? ` · ${a.note}` : ""}
                </span>
              </span>
              <span className="tabular">{formatRupiah(a.amount)}</span>
              {a.payroll ? <StatusChip tone="ok">Dipotong {a.payroll.code}</StatusChip> : <StatusChip tone="attention">Belum dipotong</StatusChip>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

async function PayrollTab({ user, month, today }: { user: User; month: string; today: string }) {
  const [rows, accounts] = await Promise.all([listPayrolls(user, month), listActiveAccounts(user)]);
  const total = rows.reduce((s, r) => s + r.total, 0);
  const unpaid = rows.filter((r) => !r.paidAt);
  const isFuture = month > today;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <form method="get" className="flex items-end gap-2">
          <input type="hidden" name="t" value="gaji" />
          <label className="text-sm">
            <span className="mb-1 block text-[12px] text-muted-foreground">Bulan</span>
            <Input type="month" name="bulan" defaultValue={month.slice(0, 7)} max={today.slice(0, 7)} className="w-44" />
          </label>
          <Button type="submit" variant="outline">
            Tampilkan
          </Button>
        </form>
        {!isFuture ? <DraftPayrollButton month={month.slice(0, 7)} hasDrafts={rows.length > 0} /> : null}
      </div>
      {rows.length === 0 ? (
        <Empty className="border bg-card">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <WalletIcon />
            </EmptyMedia>
            <EmptyTitle>Belum ada penggajian {monthLabel(month)}</EmptyTitle>
            <EmptyDescription>Tekan &quot;Hitung gaji bulan ini&quot;: gaji pokok prorata absensi, komisi jasa dari nota lunas, dikurangi kasbon.</EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <>
          <p className="text-sm text-muted-foreground tabular">
            Total {monthLabel(month)}: <span className="font-medium text-foreground">{formatRupiah(total)}</span> · {rows.length - unpaid.length} dari {rows.length} sudah dibayar
          </p>
          <ul className="divide-y rounded-md border bg-card text-sm">
            {rows.map((p) => (
              <li key={p.id} className="space-y-2 px-4 py-3">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span className="min-w-0 flex-1">
                    <span className="font-medium">{p.employee.name}</span>
                    <span className="ml-2 font-mono text-[12px] text-muted-foreground">{p.code}</span>
                  </span>
                  <span className="text-base font-semibold tabular">{formatRupiah(p.total)}</span>
                  {p.paidAt ? <StatusChip tone="ok">Dibayar {formatDateShort(p.paidAt)}</StatusChip> : <StatusChip tone="attention">Draf</StatusChip>}
                </div>
                <p className="text-[12px] text-muted-foreground tabular">
                  Pokok {formatRupiah(p.base)} ({p.presentDays}/{p.workDays} hari) · komisi {formatRupiah(p.commission)} · bonus {formatRupiah(p.bonus)} · kasbon −{formatRupiah(p.deductions)}
                </p>
                <div className="-ml-2 flex flex-wrap items-center gap-1">
                  {!p.paidAt ? (
                    <>
                      <PayPayrollDialog id={p.id} name={p.employee.name} total={p.total} accounts={accounts} />
                      <PayrollBonusDialog id={p.id} name={p.employee.name} bonus={p.bonus} note={p.note} />
                      <DeletePayrollButton id={p.id} />
                    </>
                  ) : null}
                  <Button asChild variant="ghost" size="sm">
                    <Link href={`/admin/tim/gaji/${p.id}`}>
                      <PrinterIcon aria-hidden /> Slip
                    </Link>
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
