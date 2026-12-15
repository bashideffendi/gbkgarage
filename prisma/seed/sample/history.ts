// Riwayat transaksi contoh 12 bulan (F5) supaya laporan keuangan & analitik punya isi saat prototipe.
// Seeded (mulberry32), idempoten: kalau penanda sudah ada, tidak dibuat ulang. Semua ID berawalan "smp_".
// Riwayat ini sengaja tidak menyentuh stok (dianggap terjadi sebelum "stok awal" data contoh, DECISIONS D80).

import type { PrismaClient } from "@/generated/prisma/client";
import { wibDateKey, wibToUtc } from "@/lib/date";
import { docPeriod, formatDocNumber } from "@/lib/doc-number";
import { generateToken } from "@/lib/token";
import { addDays, addMonths, monthStart } from "@/modules/finance/service";
import { buildSampleCustomers, mulberry32 } from "./people";
import { sampleProducts } from "./products";
import { sampleServices } from "./services";

const MARKER = "smp_h_wo_0001";
const DAY = 86_400_000;

export const sampleExpenseCategories = [
  { slug: "sewa", name: "Sewa tempat" },
  { slug: "listrik", name: "Listrik & air" },
  { slug: "internet", name: "Internet & pulsa" },
  { slug: "bahan", name: "Bahan habis pakai" },
  { slug: "alat", name: "Alat & perawatan" },
  { slug: "transport", name: "Transport & kurir" },
  { slug: "lain", name: "Lain-lain" },
] as const;

// Jasa yang paling sering dipesan dapat bobot lebih besar.
const SERVICE_WEIGHT: Record<string, number> = {
  "ganti-oli-filter": 9,
  "servis-berkala": 6,
  "tune-up": 4,
  "servis-rem": 3,
  "scan-ecu": 2,
  "servis-ac": 2,
  "kuras-oli-matic": 2,
  "cek-kaki-kaki": 2,
  "cek-kelistrikan": 1,
  "kuras-minyak-rem": 1,
  "ganti-kopling": 1,
  "ganti-aki": 1,
};
// Part yang tidak pernah terjual di riwayat → muncul sebagai "stok lambat".
const SLOW = new Set(["radiator-assy", "bohlam-h4-60-55w"]);

/** Hari buka berikutnya (Minggu tutup). */
function nextOpenDay(day: string): string {
  const next = addDays(day, 1);
  return new Date(`${next}T00:00:00Z`).getUTCDay() === 0 ? addDays(next, 1) : next;
}

export async function seedHistory(db: PrismaClient, now = new Date()) {
  if (await db.workOrder.findUnique({ where: { id: MARKER }, select: { id: true } })) return { skipped: true as const };

  const rand = mulberry32(20261214);
  const between = (min: number, max: number) => min + Math.floor(rand() * (max - min + 1));
  const chance = (p: number) => rand() < p;
  const round1000 = (n: number) => Math.round(n / 1000) * 1000;
  function weighted<T>(items: Array<[T, number]>): T {
    let r = rand() * items.reduce((s, [, w]) => s + w, 0);
    for (const [item, w] of items) if ((r -= w) <= 0) return item;
    return items[items.length - 1]![0];
  }

  const customers = buildSampleCustomers();
  const services = sampleServices.map((s) => ({ id: `smp_svc_${s.slug}`, name: s.name, price: s.price, slug: s.slug, minutes: s.durationMin }));
  const parts = sampleProducts.filter((p) => !SLOW.has(p.slug)).map((p) => ({ id: `smp_prd_${p.slug}`, name: p.name, price: p.price, cost: p.costAvg, slug: p.slug }));
  const oil = parts.find((p) => p.slug === "oli-mesin-0w20-1l")!;
  const oilFilter = parts.find((p) => p.slug === "filter-oli")!;
  const serviceTable = services.map((s) => [s, SERVICE_WEIGHT[s.slug] ?? 1] as [typeof s, number]);
  const mechanics = (await db.user.findMany({ where: { role: "MEKANIK" }, select: { id: true } })).map((u) => u.id);

  const today = wibDateKey(now);
  const firstMonth = addMonths(monthStart(today), -11);
  const counters = new Map<string, number>();
  const nextCode = async (prefix: string, at: Date) => {
    const key = `${prefix}${docPeriod(at)}`;
    if (!counters.has(key)) counters.set(key, (await db.counter.findUnique({ where: { key } }))?.value ?? 0);
    const seq = counters.get(key)! + 1;
    counters.set(key, seq);
    return formatDocNumber(prefix, at, seq);
  };

  type Row = Record<string, unknown>;
  const bookings: Row[] = [];
  const workOrders: Row[] = [];
  const woMechanics: Row[] = [];
  const events: Row[] = [];
  const estimates: Row[] = [];
  const estimateItems: Row[] = [];
  const invoices: Row[] = [];
  const invoiceItems: Row[] = [];
  const payments: Row[] = [];
  const cash: Row[] = [];
  const expenses: Row[] = [];

  // Saldo awal rekening supaya kas tidak minus.
  const start = wibToUtc(firstMonth, "07:00");
  cash.push(
    { id: "smp_h_cash_open_kas", accountId: "smp_acc_kas", date: start, direction: "IN", amount: 2_000_000, kind: "ADJUSTMENT", note: "Saldo awal (contoh)" },
    { id: "smp_h_cash_open_bank", accountId: "smp_acc_bank", date: start, direction: "IN", amount: 25_000_000, kind: "ADJUSTMENT", note: "Saldo awal (contoh)" },
  );

  let n = 0;
  let b = 0;
  let e = 0;
  for (let m = 0; m < 12; m++) {
    const month = addMonths(firstMonth, m);
    const days: string[] = [];
    for (let d = month; d < addMonths(month, 1) && d < today; d = addDays(d, 1)) {
      if (new Date(`${d}T00:00:00Z`).getUTCDay() !== 0) days.push(d); // Minggu tutup
    }
    if (days.length === 0) continue;
    const perMonth = Math.round((30 + m * 2 + between(0, 8)) * (days.length / 26));

    for (let i = 0; i < perMonth; i++) {
      n++;
      const id = `smp_h_wo_${String(n).padStart(4, "0")}`;
      const day = days[between(0, days.length - 1)]!;
      // Pelanggan awal lebih sering kembali (pangkat 1,6 → condong ke indeks kecil).
      const customer = customers[Math.floor(Math.pow(rand(), 1.6) * customers.length)]!;
      const vehicle = customer.vehicles[between(0, customer.vehicles.length - 1)]!;
      const createdAt = wibToUtc(day, `${String(between(8, 15)).padStart(2, "0")}:${String(between(0, 59)).padStart(2, "0")}`);
      const startedAt = new Date(createdAt.getTime() + between(10, 90) * 60_000);
      const readyAt = new Date(startedAt.getTime() + between(45, 240) * 60_000);
      // Diambil di jam buka: hari yang sama kalau siap sebelum 16.00 WIB, kalau tidak besok pagi.
      const readyHour = (readyAt.getUTCHours() + 7) % 24;
      const pickedUpAt =
        readyHour < 16 && chance(0.75)
          ? new Date(readyAt.getTime() + between(15, Math.max(20, (17 - readyHour) * 60)) * 60_000)
          : wibToUtc(nextOpenDay(wibDateKey(readyAt)), `${String(between(8, 11)).padStart(2, "0")}:${String(between(0, 59)).padStart(2, "0")}`);
      const base = weighted(serviceTable);
      const fromBooking = chance(0.62);
      const code = await nextCode("W", createdAt);

      if (fromBooking) {
        b++;
        bookings.push({
          id: `smp_h_bk_${String(b).padStart(4, "0")}`,
          code: await nextCode("B", createdAt),
          token: generateToken(),
          tokenExpiresAt: new Date(createdAt.getTime() + 7 * DAY),
          customerId: customer.id,
          vehicleId: vehicle.id,
          slotStart: createdAt,
          slotMinutes: base.minutes,
          serviceItemIds: [base.id],
          status: "CHECKED_IN",
          source: chance(0.8) ? "WEBSITE" : "ADMIN",
          confirmedAt: new Date(createdAt.getTime() - between(2, 40) * 3_600_000),
          workOrderId: id,
          createdAt: new Date(createdAt.getTime() - between(1, 5) * DAY),
        });
      }

      // Pekerjaan: jasa utama (+oli & filter untuk ganti oli) lalu usulan estimasi.
      type Line = { kind: "LABOR" | "PART"; ref: { id: string; name: string; price: number; cost?: number }; qty: number };
      const lines: Line[] = [{ kind: "LABOR", ref: base, qty: 1 }];
      if (base.slug === "ganti-oli-filter" || base.slug === "servis-berkala") lines.push({ kind: "PART", ref: oil, qty: 3 }, { kind: "PART", ref: oilFilter, qty: 1 });

      const unpaid = pickedUpAt.getTime() > now.getTime() - 45 * DAY && chance(0.08);
      const recent = pickedUpAt.getTime() > now.getTime() - DAY;
      const pickup = recent ? null : pickedUpAt;

      if (chance(0.6)) {
        const estId = `${id}_est`;
        const sentAt = new Date(startedAt.getTime() - 5 * 60_000);
        const respondedAt = new Date(sentAt.getTime() + between(5, 90) * 60_000);
        estimates.push({ id: estId, workOrderId: id, round: 1, status: "RESPONDED", sentAt, respondedAt, respondedVia: chance(0.75) ? "PORTAL" : "PHONE", responderName: customer.name, createdAt: sentAt });
        const count = between(1, 3);
        for (let k = 0; k < count; k++) {
          const isPart = chance(0.6);
          const ref = isPart ? parts[between(0, parts.length - 1)]! : weighted(serviceTable);
          // Usulan tidak boleh mengulang pekerjaan yang sudah ada (nota tidak menagih dua kali).
          if (lines.some((l) => l.ref.id === ref.id)) continue;
          const qty = isPart ? between(1, 2) : 1;
          const approved = chance(0.72);
          estimateItems.push({
            id: `${estId}_${k}`,
            estimateId: estId,
            kind: isPart ? "PART" : "LABOR",
            serviceItemId: isPart ? null : ref.id,
            productId: isPart ? ref.id : null,
            description: ref.name,
            qty,
            unitPrice: ref.price,
            priority: chance(0.3) ? "URGENT" : "RECOMMENDED",
            decision: approved ? "APPROVED" : "DECLINED",
            createdAt: sentAt,
          });
          if (approved) lines.push({ kind: isPart ? "PART" : "LABOR", ref, qty });
        }
      }

      workOrders.push({
        id,
        code,
        token: generateToken(),
        tokenExpiresAt: pickup ? new Date(pickup.getTime() + 90 * DAY) : null,
        customerId: customer.id,
        vehicleId: vehicle.id,
        odometerIn: Math.max(1000, vehicle.lastOdometer - (11 - m) * 900 - between(0, 500)),
        complaint: fromBooking ? `Booking: ${base.name}` : base.name,
        status: pickup ? "DONE" : "READY",
        statusAt: pickup ?? readyAt,
        startedAt,
        readyAt,
        pickedUpAt: pickup,
        pickedUpUnpaid: unpaid && !!pickup,
        createdAt,
      });
      if (mechanics.length) woMechanics.push({ workOrderId: id, userId: mechanics[n % mechanics.length]! });
      for (const [at, from, to] of [
        [startedAt, "QUEUED", "IN_PROGRESS"],
        [readyAt, "IN_PROGRESS", "READY"],
        ...(pickup ? [[pickup, "READY", "DONE"]] : []),
      ] as Array<[Date, string, string]>) {
        events.push({ id: `${id}_ev_${to}`, workOrderId: id, at, type: "STATUS", fromStatus: from, toStatus: to, isPublic: true });
      }

      // Nota: terbit saat siap, dibayar saat diambil.
      const invId = `smp_h_inv_${String(n).padStart(4, "0")}`;
      let subtotal = 0;
      lines.forEach((l, idx) => {
        subtotal += l.qty * l.ref.price;
        invoiceItems.push({
          id: `${invId}_${idx}`,
          invoiceId: invId,
          kind: l.kind,
          serviceItemId: l.kind === "LABOR" ? l.ref.id : null,
          productId: l.kind === "PART" ? l.ref.id : null,
          description: l.ref.name,
          qty: l.qty,
          unitPrice: l.ref.price,
          unitCostSnapshot: l.kind === "PART" ? l.ref.cost ?? null : null,
          sortOrder: idx,
        });
      });
      const discount = chance(0.12) ? round1000(subtotal * (between(5, 10) / 100)) : 0;
      const total = subtotal - discount;
      const partial = unpaid && chance(0.35);
      const paidTotal = !pickup || unpaid ? (partial ? round1000(total / 2) : 0) : total;
      const status = paidTotal === total ? "PAID" : paidTotal > 0 ? "PARTIAL" : "UNPAID";
      const paidAt = status === "PAID" ? pickup : null;
      const invCode = await nextCode("N", readyAt);
      invoices.push({
        id: invId,
        code: invCode,
        source: "WORKORDER",
        workOrderId: id,
        customerId: customer.id,
        status,
        subtotal,
        discount,
        total,
        paidTotal,
        issuedAt: readyAt,
        paidAt,
        createdAt: readyAt,
      });
      if (paidTotal > 0) {
        const method = weighted<"CASH" | "TRANSFER" | "QRIS">([
          ["CASH", 5],
          ["TRANSFER", 3],
          ["QRIS", 2],
        ]);
        const accountId = method === "CASH" ? "smp_acc_kas" : "smp_acc_bank";
        const payId = `${invId}_pay`;
        const at = pickup ?? readyAt;
        payments.push({ id: payId, invoiceId: invId, method, amount: paidTotal, status: "ACCEPTED", accountId, submittedBy: "STAFF", verifiedAt: at, createdAt: at });
        cash.push({ id: `${payId}_cash`, accountId, date: at, direction: "IN", amount: paidTotal, kind: "PAYMENT", refId: payId, note: `Pembayaran ${invCode}` });
      }
    }

    // Booking yang tidak datang / dibatalkan (tanpa WO).
    const lost = Math.round(perMonth * 0.12);
    for (let i = 0; i < lost; i++) {
      b++;
      const customer = customers[between(0, customers.length - 1)]!;
      const day = days[between(0, days.length - 1)]!;
      const slotStart = wibToUtc(day, `${String(between(8, 15)).padStart(2, "0")}:00`);
      const noShow = chance(0.6);
      bookings.push({
        id: `smp_h_bk_${String(b).padStart(4, "0")}`,
        code: await nextCode("B", slotStart),
        token: generateToken(),
        tokenExpiresAt: new Date(slotStart.getTime() + 7 * DAY),
        customerId: customer.id,
        vehicleId: customer.vehicles[0]!.id,
        slotStart,
        slotMinutes: 60,
        serviceItemIds: [weighted(serviceTable).id],
        status: noShow ? "NO_SHOW" : "CANCELLED",
        source: "WEBSITE",
        cancelReason: noShow ? null : "Pelanggan berhalangan",
        createdAt: new Date(slotStart.getTime() - between(1, 4) * DAY),
      });
    }

    // Beban bulanan.
    const monthlyExpenses: Array<[string, number, number, string]> = [
      ["sewa", 2_500_000, 1, "smp_acc_bank"],
      ["listrik", round1000(between(650, 950) * 1000), 20, "smp_acc_bank"],
      ["internet", 350_000, 5, "smp_acc_bank"],
      ["bahan", round1000(between(250, 600) * 1000), 10, "smp_acc_kas"],
      ["bahan", round1000(between(150, 400) * 1000), 24, "smp_acc_kas"],
      ["transport", round1000(between(80, 250) * 1000), 15, "smp_acc_kas"],
      ...(chance(0.4) ? [["alat", round1000(between(300, 1500) * 1000), 12, "smp_acc_bank"] as [string, number, number, string]] : []),
      ...(chance(0.5) ? [["lain", round1000(between(50, 300) * 1000), 18, "smp_acc_kas"] as [string, number, number, string]] : []),
    ];
    for (const [cat, amount, dom, accountId] of monthlyExpenses) {
      const day = `${month.slice(0, 8)}${String(dom).padStart(2, "0")}`;
      if (day >= today) continue;
      e++;
      const expId = `smp_h_exp_${String(e).padStart(4, "0")}`;
      const date = wibToUtc(day, "12:00");
      const catName = sampleExpenseCategories.find((c) => c.slug === cat)!.name;
      expenses.push({ id: expId, date, categoryId: `smp_ecat_${cat}`, amount, accountId, note: "Contoh", createdAt: date });
      cash.push({ id: `${expId}_cash`, accountId, date, direction: "OUT", amount, kind: "EXPENSE", refId: expId, note: `${catName}: Contoh` });
    }
    // Gaji contoh dibayar di hari terakhir bulan (sebelum ada modul SDM di F7).
    const payday = addDays(addMonths(month, 1), -1);
    if (payday < today) {
      cash.push({ id: `smp_h_pay_${month.slice(0, 7)}`, accountId: "smp_acc_bank", date: wibToUtc(payday, "16:00"), direction: "OUT", amount: 7_500_000, kind: "PAYROLL", note: "Gaji tim (contoh)" });
    }
    // Setoran tunai ke bank tiap akhir bulan.
    if (payday < today) {
      const ref = `smp_h_trf_${month.slice(0, 7)}`;
      for (const [accountId, direction] of [
        ["smp_acc_kas", "OUT"],
        ["smp_acc_bank", "IN"],
      ] as const) {
        cash.push({ id: `${ref}_${direction}`, accountId, date: wibToUtc(payday, "17:00"), direction, amount: 5_000_000, kind: "TRANSFER", refId: ref, note: "Setor kas ke bank (contoh)" });
      }
    }
  }

  // Urutan sisip mengikuti foreign key. createMany = sedikit round-trip.
  await db.$transaction(
    async (tx) => {
      for (const [i, c] of sampleExpenseCategories.entries()) {
        await tx.expenseCategory.upsert({ where: { id: `smp_ecat_${c.slug}` }, update: {}, create: { id: `smp_ecat_${c.slug}`, name: c.name, sortOrder: (i + 1) * 10 } });
      }
      /* eslint-disable @typescript-eslint/no-explicit-any */
      await tx.workOrder.createMany({ data: workOrders as any });
      await tx.workOrderMechanic.createMany({ data: woMechanics as any });
      await tx.workOrderEvent.createMany({ data: events as any });
      await tx.booking.createMany({ data: bookings as any });
      await tx.estimate.createMany({ data: estimates as any });
      await tx.estimateItem.createMany({ data: estimateItems as any });
      await tx.invoice.createMany({ data: invoices as any });
      await tx.invoiceItem.createMany({ data: invoiceItems as any });
      await tx.payment.createMany({ data: payments as any });
      await tx.expense.createMany({ data: expenses as any });
      await tx.cashEntry.createMany({ data: cash as any });
      /* eslint-enable @typescript-eslint/no-explicit-any */
      // Servis terakhir per kendaraan (dipakai pengingat servis di F6).
      await tx.$executeRaw`
        UPDATE vehicle v SET "lastServiceAt" = x.m
        FROM (SELECT "vehicleId", MAX("pickedUpAt") AS m FROM work_order WHERE id LIKE 'smp_h_wo_%' AND "pickedUpAt" IS NOT NULL GROUP BY 1) x
        WHERE v.id = x."vehicleId" AND (v."lastServiceAt" IS NULL OR v."lastServiceAt" < x.m)`;
      for (const [key, value] of counters) {
        await tx.counter.upsert({ where: { key }, update: { value }, create: { key, value } });
      }
    },
    { timeout: 120_000 },
  );
  return { skipped: false as const, workOrders: workOrders.length, bookings: bookings.length, invoices: invoices.length, expenses: expenses.length, cashEntries: cash.length };
}
