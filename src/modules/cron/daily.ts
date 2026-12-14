import { voidInvoiceTx } from "@/modules/invoice/store";
import { Prisma } from "@/generated/prisma/client";
import { audit } from "@/lib/audit";
import { db } from "@/lib/db";
import { wibDateKey, wibToUtc } from "@/lib/date";
import { deleteObject, isStorageConfigured } from "@/lib/storage";
import { release } from "@/lib/stock";
import { addDays } from "@/modules/booking/service";
import { deliverPush, notifyRoles, type Note } from "@/modules/notify/service";
import { generateReminders, type ReminderRun } from "@/modules/crm/reminders";
import { morningSummaryText, type DailySummary } from "./service";

// Tugas harian 06.00 WIB (SPEC 9). Idempoten: tercatat di CronRun(job, runDate), dan setiap langkah aman diulang.

export const DAILY_JOB = "daily";
const MEDIA_ORPHAN_HOURS = 24;

export type DailyResult = DailySummary & {
  runDate: string;
  expiredOrders: number;
  rateLimitsDeleted: number;
  orphanMediaDeleted: number;
  summaryPushed: boolean;
  reminders?: ReminderRun;
  skipped?: boolean;
};

async function expireOrders(now: Date): Promise<number> {
  const due = await db.order.findMany({
    where: { status: "AWAITING_PAYMENT", expiresAt: { lte: now } },
    select: { id: true, code: true },
    take: 500,
  });
  let count = 0;
  for (const order of due) {
    await db.$transaction(async (tx) => {
      // updateMany dengan syarat status supaya aman bila dua run berjalan bersamaan.
      const res = await tx.order.updateMany({ where: { id: order.id, status: "AWAITING_PAYMENT" }, data: { status: "EXPIRED", closedAt: now } });
      if (res.count === 0) return;
      await release(tx, "ORDER", order.id);
      // Nota pesanan yang belum dibayar ikut dibatalkan supaya tidak tercatat sebagai piutang.
      const fresh = await tx.order.findUniqueOrThrow({ where: { id: order.id }, select: { invoice: { select: { id: true, status: true, paidTotal: true } } } });
      if (fresh.invoice && fresh.invoice.status === "UNPAID" && fresh.invoice.paidTotal === 0) {
        await voidInvoiceTx(tx, { invoiceId: fresh.invoice.id, reason: "Pesanan kedaluwarsa", returnStock: false, actorId: null, now });
      }
      await audit(tx, { actorId: null, action: "order.expire", entity: "order", entityId: order.id, diff: { code: order.code } });
      count++;
    });
  }
  return count;
}

async function cleanup(now: Date): Promise<{ rateLimitsDeleted: number; orphanMediaDeleted: number }> {
  const { count: rateLimitsDeleted } = await db.rateLimit.deleteMany({ where: { expiresAt: { lt: now } } });
  await db.ongkirCache.deleteMany({ where: { expiresAt: { lt: now } } });
  const cutoff = new Date(now.getTime() - MEDIA_ORPHAN_HOURS * 3600_000);
  const orphans = await db.media.findMany({ where: { confirmedAt: null, createdAt: { lt: cutoff } }, select: { id: true, key: true }, take: 200 });
  let orphanMediaDeleted = 0;
  for (const m of orphans) {
    try {
      if (isStorageConfigured()) await deleteObject(m.key);
      await db.media.delete({ where: { id: m.id } });
      orphanMediaDeleted++;
    } catch (error) {
      console.warn("[cron] gagal hapus media", m.key, error);
    }
  }
  return { rateLimitsDeleted, orphanMediaDeleted };
}

async function summarize(now: Date): Promise<DailySummary> {
  const today = wibDateKey(now);
  const tomorrow = addDays(today, 1);
  const dayAfter = addDays(today, 2);
  const active = { in: ["PENDING", "CONFIRMED"] as ("PENDING" | "CONFIRMED")[] };
  const [bookingsToday, pendingBookings, bookingsTomorrow, low, remindersQueued] = await Promise.all([
    db.booking.count({ where: { status: active, slotStart: { gte: wibToUtc(today, "00:00"), lt: wibToUtc(tomorrow, "00:00") } } }),
    db.booking.count({ where: { status: "PENDING", slotStart: { gte: now } } }),
    db.booking.count({ where: { status: active, slotStart: { gte: wibToUtc(tomorrow, "00:00"), lt: wibToUtc(dayAfter, "00:00") } } }),
    db.$queryRaw<{ n: bigint }[]>(Prisma.sql`SELECT COUNT(*)::bigint AS n FROM product WHERE active AND "minStock" > 0 AND "onHand" < "minStock"`),
    db.serviceReminder.count({ where: { status: "QUEUED", dueDate: { lt: wibToUtc(addDays(today, 8), "00:00") } } }),
  ]);
  return { bookingsToday, pendingBookings, bookingsTomorrow, lowStock: Number(low[0]?.n ?? 0), remindersQueued };
}

export async function runDaily(now = new Date()): Promise<DailyResult> {
  const runDate = wibDateKey(now);
  const existing = await db.cronRun.findUnique({ where: { job_runDate: { job: DAILY_JOB, runDate } } });
  if (existing?.finishedAt) return { ...(existing.result as unknown as DailyResult), skipped: true };
  if (!existing) {
    try {
      await db.cronRun.create({ data: { job: DAILY_JOB, runDate } });
    } catch (error) {
      if (!(error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002")) throw error;
    }
  }

  const expiredOrders = await expireOrders(now);
  const { rateLimitsDeleted, orphanMediaDeleted } = await cleanup(now);
  const reminders = await generateReminders(now);
  const summary = await summarize(now);
  const text = morningSummaryText(summary);

  // Push ringkasan + penanda selesai dalam satu transaksi: run ulang di hari yang sama tidak mengirim dua kali.
  let note = null as Note | null;
  const result: DailyResult = { runDate, ...summary, expiredOrders, rateLimitsDeleted, orphanMediaDeleted, summaryPushed: false, reminders };
  await db.$transaction(async (tx) => {
    const claimed = await tx.cronRun.updateMany({ where: { job: DAILY_JOB, runDate, finishedAt: null }, data: { finishedAt: new Date() } });
    if (claimed.count === 0) return;
    if (text) {
      note = await notifyRoles(tx, ["OWNER", "ADMIN"], { title: "Ringkasan pagi", body: text, href: "/admin" });
      result.summaryPushed = true;
    }
    await tx.cronRun.update({ where: { job_runDate: { job: DAILY_JOB, runDate } }, data: { result: result as unknown as Prisma.InputJsonValue } });
  });
  await deliverPush(note);
  return result;
}
