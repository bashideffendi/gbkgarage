// Karyawan, absensi bulan berjalan, dan satu kasbon contoh (F7). Idempoten (ID tetap + skipDuplicates), ID "smp_".
// Gaji bulan-bulan sebelumnya sudah tercatat sebagai kas PAYROLL di riwayat contoh, jadi penggajian dihitung dari bulan ini.

import type { PrismaClient } from "@/generated/prisma/client";
import { wibDateKey, wibToUtc } from "@/lib/date";
import { addDays, monthStart } from "@/modules/finance/service";
import { mulberry32 } from "./people";

export async function seedHr(db: PrismaClient, now = new Date()) {
  const users = new Set((await db.user.findMany({ where: { id: { in: ["smp_usr_admin", "smp_usr_mekanik"] } }, select: { id: true } })).map((u) => u.id));
  const employees = [
    { id: "smp_emp_admin", name: "Admin Contoh", position: "Admin", userId: users.has("smp_usr_admin") ? "smp_usr_admin" : null, baseSalary: 2_800_000, commissionBps: 0, joinedAt: "2024-03-01" },
    { id: "smp_emp_mekanik", name: "Mekanik Contoh", position: "Mekanik", userId: users.has("smp_usr_mekanik") ? "smp_usr_mekanik" : null, baseSalary: 2_500_000, commissionBps: 1000, joinedAt: "2024-03-01" },
    { id: "smp_emp_joko", name: "Joko Prasetyo", position: "Mekanik", userId: null, baseSalary: 2_300_000, commissionBps: 500, joinedAt: "2025-06-02" },
    { id: "smp_emp_dimas", name: "Dimas Saputra", position: "Helper", userId: null, baseSalary: 1_800_000, commissionBps: 0, joinedAt: wibDateKey(new Date(now.getTime() - 20 * 86_400_000)) },
  ];
  const emp = await db.employee.createMany({
    data: employees.map((e) => ({ ...e, phone: null, joinedAt: wibToUtc(e.joinedAt, "00:00") })),
    skipDuplicates: true,
  });

  // Absensi bulan ini sampai kemarin (hari ini diisi sendiri lewat tombol Masuk/Pulang).
  const rand = mulberry32(77);
  const today = wibDateKey(now);
  const rows = [];
  for (const e of employees) {
    for (let d = monthStart(today); d < today; d = addDays(d, 1)) {
      if (new Date(`${d}T00:00:00Z`).getUTCDay() === 0 || d < e.joinedAt) continue;
      const r = rand();
      const status = r < 0.04 ? "ABSENT" : r < 0.08 ? "SICK" : "PRESENT";
      const inMin = 7 * 60 + 40 + Math.floor(rand() * 35);
      const outMin = 16 * 60 + 50 + Math.floor(rand() * 50);
      const t = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
      rows.push({
        id: `smp_att_${e.id.slice(8)}_${d.replaceAll("-", "")}`,
        employeeId: e.id,
        date: wibToUtc(d, "00:00"),
        status: status as "PRESENT" | "SICK" | "ABSENT",
        checkIn: status === "PRESENT" ? wibToUtc(d, t(inMin)) : null,
        checkOut: status === "PRESENT" ? wibToUtc(d, t(outMin)) : null,
        note: status === "SICK" ? "Izin sakit (contoh)" : null,
      });
    }
  }
  const att = await db.attendance.createMany({ data: rows, skipDuplicates: true });

  // Satu kasbon contoh bulan ini, uangnya keluar dari kas tunai.
  let advances = 0;
  if (!(await db.cashAdvance.findUnique({ where: { id: "smp_adv_0001" }, select: { id: true } })) && (await db.cashAccount.findUnique({ where: { id: "smp_acc_kas" }, select: { id: true } }))) {
    const date = wibToUtc(addDays(monthStart(today), 4) < today ? addDays(monthStart(today), 4) : today, "12:00");
    await db.$transaction([
      db.cashAdvance.create({ data: { id: "smp_adv_0001", employeeId: "smp_emp_joko", date, amount: 300_000, note: "Contoh", accountId: "smp_acc_kas" } }),
      db.cashEntry.create({ data: { id: "smp_adv_0001_cash", accountId: "smp_acc_kas", date, direction: "OUT", amount: 300_000, kind: "PAYROLL", refId: "smp_adv_0001", note: "Kasbon Joko Prasetyo: Contoh" } }),
    ]);
    advances = 1;
  }
  return { employees: emp.count, attendance: att.count, advances };
}
