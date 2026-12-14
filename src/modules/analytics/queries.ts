import { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { assertCan, type AuthUser } from "@/lib/rbac";
import { periodBounds } from "@/modules/finance/queries";
import { monthsIn, type Period } from "@/modules/finance/service";

// Analitik (SPEC 7.9). Operasional untuk OWNER & ADMIN (tanpa rupiah), keuangan hanya OWNER.
// Setiap angka dikembalikan bersama n (jumlah data) supaya grafik bisa menuliskannya.

type P = Pick<Period, "from" | "to">;
const TZ = "Asia/Jakarta";

export async function operationalStats(user: AuthUser, period: P) {
  assertCan(user, "analytics.read");
  const range = periodBounds(period);
  const [unitsMonthly, sources, bookings, stages, estimate, services, parts, customers, rating, reminders] = await Promise.all([
    // Unit masuk per bulan (WO yang tidak dibatalkan), dipisah dari booking vs walk-in.
    db.$queryRaw<Array<{ m: string; booking: bigint; walkin: bigint }>>(Prisma.sql`
      SELECT to_char(date_trunc('month', w."createdAt" AT TIME ZONE 'UTC' AT TIME ZONE ${TZ}), 'YYYY-MM-DD') AS m,
             COUNT(*) FILTER (WHERE b.id IS NOT NULL) AS booking, COUNT(*) FILTER (WHERE b.id IS NULL) AS walkin
      FROM work_order w LEFT JOIN booking b ON b."workOrderId" = w.id
      WHERE w.status <> 'CANCELLED' AND w."createdAt" >= ${range.gte} AND w."createdAt" < ${range.lt}
      GROUP BY 1`),
    db.workOrder.count({ where: { status: { not: "CANCELLED" }, createdAt: range } }),
    db.booking.groupBy({ by: ["status"], where: { slotStart: range }, _count: true }),
    // Rata-rata jam per tahap untuk WO yang selesai di periode.
    db.$queryRaw<Array<{ queue: number | null; work: number | null; pickup: number | null; n: bigint }>>(Prisma.sql`
      SELECT AVG(EXTRACT(EPOCH FROM ("startedAt" - "createdAt")) / 3600)::float8 AS queue,
             AVG(EXTRACT(EPOCH FROM ("readyAt" - "startedAt")) / 3600)::float8 AS work,
             AVG(EXTRACT(EPOCH FROM ("pickedUpAt" - "readyAt")) / 3600)::float8 AS pickup,
             COUNT(*) AS n
      FROM work_order WHERE status = 'DONE' AND "pickedUpAt" >= ${range.gte} AND "pickedUpAt" < ${range.lt}
        AND "startedAt" IS NOT NULL AND "readyAt" IS NOT NULL`),
    db.$queryRaw<Array<{ approved: bigint; declined: bigint }>>(Prisma.sql`
      SELECT COUNT(*) FILTER (WHERE ei.decision = 'APPROVED') AS approved, COUNT(*) FILTER (WHERE ei.decision = 'DECLINED') AS declined
      FROM estimate_item ei JOIN estimate e ON e.id = ei."estimateId"
      WHERE e."respondedAt" >= ${range.gte} AND e."respondedAt" < ${range.lt}`),
    db.$queryRaw<Array<{ name: string; n: bigint }>>(Prisma.sql`
      SELECT COALESCE(s.name, ii.description) AS name, SUM(ii.qty) AS n
      FROM invoice_item ii JOIN invoice i ON i.id = ii."invoiceId" LEFT JOIN service_item s ON s.id = ii."serviceItemId"
      WHERE ii.kind = 'LABOR' AND i.status IN ('PAID','PARTIAL') AND i."issuedAt" >= ${range.gte} AND i."issuedAt" < ${range.lt}
      GROUP BY 1 ORDER BY 2 DESC LIMIT 8`),
    db.$queryRaw<Array<{ name: string; n: bigint }>>(Prisma.sql`
      SELECT p.name AS name, SUM(ii.qty) AS n
      FROM invoice_item ii JOIN invoice i ON i.id = ii."invoiceId" JOIN product p ON p.id = ii."productId"
      WHERE ii.kind = 'PART' AND i.status IN ('PAID','PARTIAL') AND i."issuedAt" >= ${range.gte} AND i."issuedAt" < ${range.lt}
      GROUP BY 1 ORDER BY 2 DESC LIMIT 8`),
    // Pelanggan baru = WO pertama mereka jatuh di periode ini.
    db.$queryRaw<Array<{ fresh: bigint; returning: bigint }>>(Prisma.sql`
      WITH active AS (
        SELECT DISTINCT "customerId" FROM work_order WHERE status <> 'CANCELLED' AND "createdAt" >= ${range.gte} AND "createdAt" < ${range.lt}
      ), first AS (
        SELECT "customerId", MIN("createdAt") AS first_at FROM work_order WHERE status <> 'CANCELLED' GROUP BY 1
      )
      SELECT COUNT(*) FILTER (WHERE f.first_at >= ${range.gte}) AS fresh, COUNT(*) FILTER (WHERE f.first_at < ${range.gte}) AS returning
      FROM active a JOIN first f ON f."customerId" = a."customerId"`),
    db.review.aggregate({ where: { submittedAt: range, rating: { not: null } }, _avg: { rating: true }, _count: true }),
    // Pengingat yang dikirim di periode: berapa yang berujung servis/booking.
    db.serviceReminder.groupBy({ by: ["status"], where: { sentAt: range }, _count: true }),
  ]);
  const months = monthsIn({ key: "", label: "", ...period }).map((m) => {
    const r = unitsMonthly.find((u) => u.m === m);
    return { month: m, booking: Number(r?.booking ?? 0), walkin: Number(r?.walkin ?? 0) };
  });
  const b = (s: string) => bookings.find((x) => x.status === s)?._count ?? 0;
  const arrived = b("CHECKED_IN");
  const noShow = b("NO_SHOW");
  const st = stages[0];
  const est = estimate[0];
  const approved = Number(est?.approved ?? 0);
  const declined = Number(est?.declined ?? 0);
  const cust = customers[0];
  return {
    units: { total: sources, booking: months.reduce((s, m) => s + m.booking, 0), walkin: months.reduce((s, m) => s + m.walkin, 0), months },
    arrival: { arrived, noShow, rate: arrived + noShow === 0 ? null : Math.round((arrived / (arrived + noShow)) * 1000) / 10, n: arrived + noShow },
    stages: { queue: st?.queue ?? null, work: st?.work ?? null, pickup: st?.pickup ?? null, n: Number(st?.n ?? 0) },
    approval: { approved, declined, rate: approved + declined === 0 ? null : Math.round((approved / (approved + declined)) * 1000) / 10, n: approved + declined },
    topServices: services.map((s) => ({ name: s.name, n: Number(s.n) })),
    topParts: parts.map((s) => ({ name: s.name, n: Number(s.n) })),
    customers: { fresh: Number(cust?.fresh ?? 0), returning: Number(cust?.returning ?? 0) },
    rating: { average: rating._avg.rating === null ? null : Math.round(rating._avg.rating * 10) / 10, n: rating._count },
    reminders: (() => {
      const sent = reminders.reduce((n, r) => n + r._count, 0);
      const booked = reminders.find((r) => r.status === "BOOKED")?._count ?? 0;
      return { sent, booked, rate: sent === 0 ? null : Math.round((booked / sent) * 1000) / 10 };
    })(),
  };
}
export type OperationalStats = Awaited<ReturnType<typeof operationalStats>>;

export async function financialStats(user: AuthUser, period: P, now = new Date()) {
  assertCan(user, "finance.read");
  const range = periodBounds(period);
  const slowCutoff = new Date(now.getTime() - 90 * 86_400_000);
  const [approvalValue, margins, slow] = await Promise.all([
    db.$queryRaw<Array<{ approved: bigint | null; offered: bigint | null }>>(Prisma.sql`
      SELECT SUM(ei.qty * COALESCE(ei."unitPrice", 0)) FILTER (WHERE ei.decision = 'APPROVED') AS approved,
             SUM(ei.qty * COALESCE(ei."unitPrice", 0)) FILTER (WHERE ei.decision IN ('APPROVED','DECLINED')) AS offered
      FROM estimate_item ei JOIN estimate e ON e.id = ei."estimateId"
      WHERE e."respondedAt" >= ${range.gte} AND e."respondedAt" < ${range.lt}`),
    db.$queryRaw<Array<{ name: string; sales: bigint; cogs: bigint }>>(Prisma.sql`
      SELECT c.name AS name, SUM(ii.qty * ii."unitPrice" - ii.discount) AS sales, SUM(ii.qty * COALESCE(ii."unitCostSnapshot", 0)) AS cogs
      FROM invoice_item ii JOIN invoice i ON i.id = ii."invoiceId" JOIN product p ON p.id = ii."productId" JOIN product_category c ON c.id = p."categoryId"
      WHERE ii.kind = 'PART' AND i.status IN ('PAID','PARTIAL') AND i."issuedAt" >= ${range.gte} AND i."issuedAt" < ${range.lt}
      GROUP BY 1 ORDER BY 2 DESC`),
    // Stok lambat: ada stok tapi tidak keluar (jual/WO) 90 hari terakhir, dan tidak terjual di nota 90 hari terakhir.
    db.$queryRaw<Array<{ id: string; name: string; sku: string; onHand: number; costAvg: number; last_out: Date | null }>>(Prisma.sql`
      SELECT p.id, p.name, p.sku, p."onHand", p."costAvg",
             GREATEST(
               (SELECT MAX(m.at) FROM stock_movement m WHERE m."productId" = p.id AND m.qty < 0 AND m.type IN ('SALE','WORKORDER')),
               (SELECT MAX(i."issuedAt") FROM invoice_item ii JOIN invoice i ON i.id = ii."invoiceId" WHERE ii."productId" = p.id AND i.status IN ('PAID','PARTIAL'))
             ) AS last_out
      FROM product p WHERE p.active AND p."onHand" > 0`),
  ]);
  const av = approvalValue[0];
  const slowItems = slow
    .filter((s) => !s.last_out || s.last_out < slowCutoff)
    .map((s) => ({ ...s, value: s.onHand * s.costAvg }))
    .sort((a, b) => b.value - a.value);
  return {
    approvalValue: { approved: Number(av?.approved ?? 0), offered: Number(av?.offered ?? 0) },
    margins: margins.map((m) => {
      const sales = Number(m.sales);
      const cogs = Number(m.cogs);
      return { name: m.name, sales, cogs, margin: sales === 0 ? null : Math.round(((sales - cogs) / sales) * 1000) / 10 };
    }),
    slow: { items: slowItems.slice(0, 15), count: slowItems.length, value: slowItems.reduce((s, i) => s + i.value, 0) },
  };
}
export type FinancialStats = Awaited<ReturnType<typeof financialStats>>;
