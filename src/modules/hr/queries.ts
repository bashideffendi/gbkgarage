// Query baca SDM. Gaji pokok, komisi, kasbon, dan penggajian hanya untuk OWNER (hr.payroll) dan dibuang di server.

import "server-only";
import { db, type Tx } from "@/lib/db";
import { wibDateKey, wibToUtc } from "@/lib/date";
import { assertCan, can, type AuthUser } from "@/lib/rbac";
import { addDays, addMonths, type DateKey } from "@/modules/finance/service";
import { lineTotal } from "@/modules/invoice/service";
import { getSetting } from "@/modules/settings/queries";
import { SETTING_KEYS, scheduleSchema } from "@/modules/settings/schema";
import type { CommissionLine } from "./service";

export const dayStart = (key: DateKey) => wibToUtc(key, "00:00");

/** Hari buka dari jadwal booking (index 0 = Minggu). Default Senin–Sabtu. */
export async function openWeekdays(): Promise<boolean[]> {
  const schedule = await getSetting(SETTING_KEYS.schedule, scheduleSchema);
  return schedule ? schedule.days.map((d) => !!d.open) : [false, true, true, true, true, true, true];
}

export async function getSelfAttendance(user: AuthUser, now = new Date()) {
  assertCan(user, "hr.self");
  const employee = await db.employee.findUnique({ where: { userId: user.id }, select: { id: true, name: true, active: true } });
  if (!employee?.active) return null;
  const today = await db.attendance.findUnique({
    where: { employeeId_date: { employeeId: employee.id, date: dayStart(wibDateKey(now)) } },
    select: { checkIn: true, checkOut: true, status: true },
  });
  return { employee, today };
}

/** Papan absensi satu hari: semua karyawan aktif. */
export async function listAttendanceDay(user: AuthUser, date: DateKey) {
  assertCan(user, "hr.attendance");
  const rows = await db.employee.findMany({
    where: { active: true, joinedAt: { lt: dayStart(addDays(date, 1)) } },
    orderBy: { name: "asc" },
    select: { id: true, name: true, position: true, attendance: { where: { date: dayStart(date) }, select: { checkIn: true, checkOut: true, status: true, note: true } } },
  });
  return rows.map(({ attendance, ...e }) => ({ ...e, record: attendance[0] ?? null }));
}

/** Rekap sebulan per karyawan (jumlah per status). */
export async function attendanceSummary(user: AuthUser, month: DateKey) {
  assertCan(user, "hr.attendance");
  const from = dayStart(month);
  const to = dayStart(addMonths(month, 1));
  const groups = await db.attendance.groupBy({ by: ["employeeId", "status"], where: { date: { gte: from, lt: to } }, _count: true });
  return groups.map((g) => ({ employeeId: g.employeeId, status: g.status, n: g._count }));
}

export async function listEmployees(user: AuthUser) {
  assertCan(user, "hr.attendance");
  const sensitive = can(user.role, "hr.payroll");
  const rows = await db.employee.findMany({
    orderBy: [{ active: "desc" }, { name: "asc" }],
    select: {
      id: true,
      name: true,
      phone: true,
      position: true,
      userId: true,
      joinedAt: true,
      active: true,
      baseSalary: true,
      commissionBps: true,
      user: { select: { name: true, role: true } },
    },
  });
  // Field 🔒 dibuang untuk ADMIN.
  return rows.map(({ baseSalary, commissionBps, ...e }) => (sensitive ? { ...e, baseSalary, commissionBps } : { ...e, baseSalary: null, commissionBps: null }));
}

/** Akun login yang belum terhubung ke karyawan (untuk pilihan di form). */
export async function listLinkableUsers(user: AuthUser) {
  assertCan(user, "hr.payroll");
  return db.user.findMany({ where: { active: true }, orderBy: { name: "asc" }, select: { id: true, name: true, role: true, employee: { select: { id: true } } } });
}

export async function listAdvances(user: AuthUser) {
  assertCan(user, "hr.payroll");
  return db.cashAdvance.findMany({
    orderBy: { date: "desc" },
    take: 100,
    select: { id: true, date: true, amount: true, note: true, payrollId: true, employee: { select: { id: true, name: true } }, payroll: { select: { code: true } } },
  });
}

export async function listPayrolls(user: AuthUser, month: DateKey) {
  assertCan(user, "hr.payroll");
  return db.payroll.findMany({
    where: { periodStart: dayStart(month) },
    orderBy: { employee: { name: "asc" } },
    select: { id: true, code: true, base: true, commission: true, bonus: true, deductions: true, total: true, paidAt: true, workDays: true, presentDays: true, note: true, employee: { select: { id: true, name: true, position: true } } },
  });
}

export async function getPayroll(user: AuthUser, id: string) {
  assertCan(user, "hr.payroll");
  return db.payroll.findUnique({
    where: { id },
    select: {
      id: true,
      code: true,
      periodStart: true,
      periodEnd: true,
      workDays: true,
      presentDays: true,
      base: true,
      commission: true,
      bonus: true,
      deductions: true,
      total: true,
      note: true,
      paidAt: true,
      accountId: true,
      employee: { select: { name: true, position: true, baseSalary: true, commissionBps: true } },
      advances: { orderBy: { date: "asc" }, select: { date: true, amount: true, note: true } },
    },
  });
}

/** Baris jasa nota PAID di periode beserta mekanik WO-nya (dasar komisi, SPEC 6.10). */
export async function commissionLines(tx: Tx, from: Date, to: Date): Promise<CommissionLine[]> {
  const items = await tx.invoiceItem.findMany({
    where: { kind: "LABOR", invoice: { status: "PAID", issuedAt: { gte: from, lt: to }, workOrderId: { not: null } } },
    select: { qty: true, unitPrice: true, discount: true, invoice: { select: { workOrder: { select: { mechanics: { select: { userId: true } } } } } } },
  });
  return items.map((i) => ({ amount: lineTotal(i), mechanicUserIds: i.invoice.workOrder?.mechanics.map((m) => m.userId) ?? [] }));
}

export async function listActiveAccounts(user: AuthUser) {
  assertCan(user, "hr.payroll");
  return db.cashAccount.findMany({ where: { active: true }, orderBy: [{ kind: "asc" }, { name: "asc" }], select: { id: true, name: true } });
}
