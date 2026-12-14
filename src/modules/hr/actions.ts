"use server";

import { revalidatePath } from "next/cache";
import { runAction, UserFacingError, type ActionResult } from "@/lib/action";
import type { Tx } from "@/lib/db";
import { wibDateKey, wibToUtc } from "@/lib/date";
import { nextDocNumber } from "@/lib/doc-number";
import { addMonths, type DateKey } from "@/modules/finance/service";
import { commissionLines, dayStart, openWeekdays } from "./queries";
import { advanceSchema, attendanceEditSchema, clockSchema, employeeSchema, payrollDraftSchema, payrollIdSchema, payrollPaySchema, payrollUpdateSchema } from "./schema";
import { commissionFor, computePayroll, workDays, type AttendanceStatus } from "./service";

// Mutasi SDM: Zod → izin → transaksi → audit (CLAUDE.md aturan 5). Uang keluar (kasbon, gaji) = CashEntry PAYROLL.

function revalidateHr() {
  revalidatePath("/admin/tim", "layout");
  revalidatePath("/admin/mekanik");
  revalidatePath("/admin");
}

async function activeAccount(tx: Tx, accountId: string) {
  const acc = await tx.cashAccount.findUnique({ where: { id: accountId }, select: { id: true, active: true } });
  if (!acc?.active) throw new UserFacingError("Akun kas tidak aktif.");
}

export async function saveEmployee(input: unknown): Promise<ActionResult<{ id: string }>> {
  const res = await runAction({
    input,
    schema: employeeSchema,
    permission: "hr.payroll",
    run: async ({ tx, data }) => {
      const userId = data.userId || null;
      if (userId) {
        const linked = await tx.employee.findUnique({ where: { userId }, select: { id: true } });
        if (linked && linked.id !== data.id) throw new UserFacingError("Akun login ini sudah terhubung ke karyawan lain.");
      }
      const values = {
        name: data.name,
        phone: data.phone,
        position: data.position,
        userId,
        baseSalary: data.baseSalary,
        commissionBps: Math.round(data.commissionPct * 100),
        joinedAt: dayStart(data.joinedAt),
        active: data.active,
      };
      const e = data.id ? await tx.employee.update({ where: { id: data.id }, data: values, select: { id: true } }) : await tx.employee.create({ data: values, select: { id: true } });
      return { result: e, audit: { action: data.id ? "employee.update" : "employee.create", entity: "employee", entityId: e.id, diff: { name: data.name, position: data.position, baseSalary: data.baseSalary, commissionBps: values.commissionBps, active: data.active } } };
    },
  });
  if (res.ok) revalidateHr();
  return res;
}

/** Absen Masuk/Pulang untuk diri sendiri (HP mekanik). Jam diambil dari server. */
export async function clock(input: unknown): Promise<ActionResult<{ at: string }>> {
  const res = await runAction({
    input,
    schema: clockSchema,
    permission: "hr.self",
    run: async ({ tx, data, user }) => {
      const emp = await tx.employee.findUnique({ where: { userId: user.id }, select: { id: true, active: true } });
      if (!emp?.active) throw new UserFacingError("Akunmu belum terhubung ke data karyawan. Minta Pemilik menghubungkannya di menu Tim.");
      const now = new Date();
      const date = dayStart(wibDateKey(now));
      const rec = await tx.attendance.findUnique({ where: { employeeId_date: { employeeId: emp.id, date } }, select: { id: true, checkIn: true, checkOut: true } });
      if (data.action === "in") {
        if (rec?.checkIn) throw new UserFacingError("Kamu sudah absen masuk hari ini.");
        await tx.attendance.upsert({ where: { employeeId_date: { employeeId: emp.id, date } }, create: { employeeId: emp.id, date, checkIn: now, status: "PRESENT" }, update: { checkIn: now, status: "PRESENT" } });
      } else {
        if (!rec?.checkIn) throw new UserFacingError("Absen masuk dulu sebelum pulang.");
        if (rec.checkOut) throw new UserFacingError("Kamu sudah absen pulang hari ini.");
        await tx.attendance.update({ where: { id: rec.id }, data: { checkOut: now } });
      }
      return { result: { at: now.toISOString() }, audit: { action: data.action === "in" ? "attendance.in" : "attendance.out", entity: "employee", entityId: emp.id } };
    },
  });
  if (res.ok) revalidateHr();
  return res;
}

/** Koreksi absensi oleh OWNER/ADMIN; alasan wajib dan tercatat di audit log (SPEC 7.10). */
export async function editAttendance(input: unknown): Promise<ActionResult<null>> {
  const res = await runAction({
    input,
    schema: attendanceEditSchema,
    permission: "hr.attendance",
    run: async ({ tx, data }) => {
      if (data.date > wibDateKey(new Date())) throw new UserFacingError("Tanggal tidak boleh di masa depan.");
      const date = dayStart(data.date);
      const checkIn = data.status === "PRESENT" && data.checkIn ? wibToUtc(data.date, data.checkIn) : null;
      const checkOut = data.status === "PRESENT" && data.checkOut ? wibToUtc(data.date, data.checkOut) : null;
      if (checkIn && checkOut && checkOut <= checkIn) throw new UserFacingError("Jam pulang harus setelah jam masuk.");
      const before = await tx.attendance.findUnique({ where: { employeeId_date: { employeeId: data.employeeId, date } }, select: { status: true, checkIn: true, checkOut: true } });
      await tx.attendance.upsert({
        where: { employeeId_date: { employeeId: data.employeeId, date } },
        create: { employeeId: data.employeeId, date, status: data.status, checkIn, checkOut, note: data.note },
        update: { status: data.status, checkIn, checkOut, note: data.note },
      });
      return {
        result: null,
        audit: {
          action: "attendance.correct",
          entity: "employee",
          entityId: data.employeeId,
          diff: { date: data.date, before: before ? { status: before.status, checkIn: before.checkIn?.toISOString() ?? null, checkOut: before.checkOut?.toISOString() ?? null } : null, status: data.status, checkIn: data.checkIn || null, checkOut: data.checkOut || null, note: data.note },
        },
      };
    },
  });
  if (res.ok) revalidateHr();
  return res;
}

export async function createAdvance(input: unknown): Promise<ActionResult<{ id: string }>> {
  const res = await runAction({
    input,
    schema: advanceSchema,
    permission: "hr.payroll",
    run: async ({ tx, data, user }) => {
      if (data.date > wibDateKey(new Date())) throw new UserFacingError("Tanggal tidak boleh di masa depan.");
      await activeAccount(tx, data.accountId);
      const emp = await tx.employee.findUnique({ where: { id: data.employeeId }, select: { name: true, active: true } });
      if (!emp?.active) throw new UserFacingError("Karyawan tidak aktif.");
      const date = data.date === wibDateKey(new Date()) ? new Date() : wibToUtc(data.date, "12:00");
      const a = await tx.cashAdvance.create({ data: { employeeId: data.employeeId, date, amount: data.amount, note: data.note || null, accountId: data.accountId }, select: { id: true } });
      await tx.cashEntry.create({ data: { accountId: data.accountId, date, direction: "OUT", amount: data.amount, kind: "PAYROLL", refId: a.id, note: `Kasbon ${emp.name}${data.note ? `: ${data.note}` : ""}`, actorId: user.id } });
      return { result: a, audit: { action: "advance.create", entity: "employee", entityId: data.employeeId, diff: { amount: data.amount, date: data.date } } };
    },
  });
  if (res.ok) revalidateHr();
  return res;
}

/** Hitung (ulang) satu penggajian draf: prorata, komisi, kasbon yang belum terpotong sampai akhir periode. */
async function calculate(tx: Tx, employeeId: string, month: DateKey, bonus: number, payrollId: string | null, open: boolean[]) {
  const emp = await tx.employee.findUniqueOrThrow({ where: { id: employeeId }, select: { userId: true, baseSalary: true, commissionBps: true, joinedAt: true } });
  const end = addMonths(month, 1);
  const from = dayStart(month);
  const to = dayStart(end);
  const [att, advances, lines] = await Promise.all([
    tx.attendance.findMany({ where: { employeeId, date: { gte: from, lt: to } }, select: { date: true, status: true } }),
    tx.cashAdvance.findMany({ where: { employeeId, date: { lt: to }, OR: [{ payrollId: null }, ...(payrollId ? [{ payrollId }] : [])] }, select: { id: true, amount: true } }),
    emp.userId && emp.commissionBps > 0 ? commissionLines(tx, from, to) : Promise.resolve([]),
  ]);
  const attendance: Record<DateKey, AttendanceStatus> = Object.fromEntries(att.map((a) => [wibDateKey(a.date), a.status]));
  const calc = computePayroll({
    baseSalary: emp.baseSalary,
    workDays: workDays(month, end, open),
    joinedAt: wibDateKey(emp.joinedAt),
    attendance,
    commission: emp.userId ? commissionFor(emp.userId, emp.commissionBps, lines) : 0,
    bonus,
    advances: advances.reduce((s, a) => s + a.amount, 0),
  });
  return { calc, advanceIds: advances.map((a) => a.id), from, to };
}

/** Buat/hitung ulang draf penggajian sebulan untuk semua karyawan aktif. Yang sudah dibayar tidak disentuh. */
export async function draftPayrolls(input: unknown): Promise<ActionResult<{ created: number; updated: number }>> {
  const open = await openWeekdays();
  const res = await runAction({
    input,
    schema: payrollDraftSchema,
    permission: "hr.payroll",
    timeoutMs: 20_000,
    run: async ({ tx, data }) => {
      const month = `${data.month}-01`;
      const to = dayStart(addMonths(month, 1));
      if (month > wibDateKey(new Date())) throw new UserFacingError("Bulan ini belum dimulai.");
      const emps = await tx.employee.findMany({ where: { active: true, joinedAt: { lt: to } }, select: { id: true, payrolls: { where: { periodStart: dayStart(month) }, select: { id: true, bonus: true, paidAt: true } } } });
      if (emps.length === 0) throw new UserFacingError("Belum ada karyawan aktif. Tambahkan di tab Karyawan.");
      let created = 0;
      let updated = 0;
      for (const e of emps) {
        const existing = e.payrolls[0];
        if (existing?.paidAt) continue;
        const { calc, advanceIds, from } = await calculate(tx, e.id, month, existing?.bonus ?? 0, existing?.id ?? null, open);
        if (calc.total < 0) throw new UserFacingError("Kasbon salah satu karyawan melebihi gajinya bulan ini. Periksa tab Kasbon.");
        const values = { workDays: calc.workDays, presentDays: calc.presentDays, base: calc.base, commission: calc.commission, bonus: calc.bonus, deductions: calc.deductions, total: calc.total };
        const p = existing
          ? await tx.payroll.update({ where: { id: existing.id }, data: values, select: { id: true } })
          : await tx.payroll.create({ data: { ...values, code: await nextDocNumber(tx, "G", to.getTime() > Date.now() ? new Date() : new Date(to.getTime() - 1)), employeeId: e.id, periodStart: from, periodEnd: to }, select: { id: true } });
        await tx.cashAdvance.updateMany({ where: { payrollId: p.id, id: { notIn: advanceIds } }, data: { payrollId: null } });
        await tx.cashAdvance.updateMany({ where: { id: { in: advanceIds } }, data: { payrollId: p.id } });
        if (existing) updated++;
        else created++;
      }
      return { result: { created, updated }, audit: { action: "payroll.draft", entity: "payroll", entityId: data.month, diff: { created, updated } } };
    },
  });
  if (res.ok) revalidateHr();
  return res;
}

export async function updatePayroll(input: unknown): Promise<ActionResult<null>> {
  const open = await openWeekdays();
  const res = await runAction({
    input,
    schema: payrollUpdateSchema,
    permission: "hr.payroll",
    run: async ({ tx, data }) => {
      const p = await tx.payroll.findUnique({ where: { id: data.id }, select: { id: true, employeeId: true, periodStart: true, paidAt: true } });
      if (!p) throw new UserFacingError("Penggajian tidak ditemukan.");
      if (p.paidAt) throw new UserFacingError("Gaji ini sudah dibayar.");
      const { calc, advanceIds } = await calculate(tx, p.employeeId, wibDateKey(p.periodStart), data.bonus, p.id, open);
      if (calc.total < 0) throw new UserFacingError("Kasbon melebihi gaji. Kurangi kasbon atau tambah bonus.");
      await tx.payroll.update({ where: { id: p.id }, data: { workDays: calc.workDays, presentDays: calc.presentDays, base: calc.base, commission: calc.commission, bonus: calc.bonus, deductions: calc.deductions, total: calc.total, note: data.note || null } });
      await tx.cashAdvance.updateMany({ where: { id: { in: advanceIds } }, data: { payrollId: p.id } });
      return { result: null, audit: { action: "payroll.update", entity: "payroll", entityId: p.id, diff: { bonus: data.bonus, total: calc.total } } };
    },
  });
  if (res.ok) revalidateHr();
  return res;
}

/** Bayar gaji: kas keluar PAYROLL sebesar total (gaji bersih setelah kasbon). */
export async function payPayroll(input: unknown): Promise<ActionResult<null>> {
  const res = await runAction({
    input,
    schema: payrollPaySchema,
    permission: "hr.payroll",
    run: async ({ tx, data, user }) => {
      await tx.$queryRaw`SELECT id FROM payroll WHERE id = ${data.id} FOR UPDATE`;
      const p = await tx.payroll.findUnique({ where: { id: data.id }, select: { id: true, code: true, total: true, paidAt: true, employee: { select: { name: true } } } });
      if (!p) throw new UserFacingError("Penggajian tidak ditemukan.");
      if (p.paidAt) throw new UserFacingError("Gaji ini sudah dibayar.");
      await activeAccount(tx, data.accountId);
      const now = new Date();
      if (p.total > 0) await tx.cashEntry.create({ data: { accountId: data.accountId, date: now, direction: "OUT", amount: p.total, kind: "PAYROLL", refId: p.id, note: `Gaji ${p.employee.name} (${p.code})`, actorId: user.id } });
      await tx.payroll.update({ where: { id: p.id }, data: { paidAt: now, accountId: data.accountId } });
      return { result: null, audit: { action: "payroll.pay", entity: "payroll", entityId: p.id, diff: { total: p.total, accountId: data.accountId } } };
    },
  });
  if (res.ok) {
    revalidateHr();
    revalidatePath("/admin/keuangan");
  }
  return res;
}

export async function deletePayroll(input: unknown): Promise<ActionResult<null>> {
  const res = await runAction({
    input,
    schema: payrollIdSchema,
    permission: "hr.payroll",
    run: async ({ tx, data }) => {
      const p = await tx.payroll.findUnique({ where: { id: data.id }, select: { id: true, code: true, paidAt: true } });
      if (!p) throw new UserFacingError("Penggajian tidak ditemukan.");
      if (p.paidAt) throw new UserFacingError("Gaji yang sudah dibayar tidak bisa dihapus.");
      await tx.cashAdvance.updateMany({ where: { payrollId: p.id }, data: { payrollId: null } });
      await tx.payroll.delete({ where: { id: p.id } });
      return { result: null, audit: { action: "payroll.delete", entity: "payroll", entityId: p.id, diff: { code: p.code } } };
    },
  });
  if (res.ok) revalidateHr();
  return res;
}
