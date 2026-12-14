import { execSync } from "node:child_process";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

// Kriteria SPEC 9: job harian dijalankan dua kali berturut-turut tanpa duplikat.
// Hanya jalan kalau DATABASE_URL_TEST diisi dan nama DB berakhiran _test.

try {
  process.loadEnvFile();
} catch {
  // CI mengisi env sendiri
}
const url = process.env.DATABASE_URL_TEST;
const usable = !!url && new URL(url).pathname.endsWith("_test");

describe.skipIf(!usable)("runDaily idempoten", () => {
  const now = new Date("2031-03-03T00:00:00Z");
  const runDate = "2031-03-03";
  const ids = { user: "itest_cron_owner", customer: "itest_cron_cus", order: "itest_cron_ord" };
  let mod: typeof import("@/modules/cron/daily");
  let db: typeof import("@/lib/db").db;

  async function cleanup() {
    await db.notification.deleteMany({ where: { userId: ids.user } });
    await db.auditLog.deleteMany({ where: { entityId: ids.order } });
    await db.order.deleteMany({ where: { id: ids.order } });
    await db.customer.deleteMany({ where: { id: ids.customer } });
    await db.user.deleteMany({ where: { id: ids.user } });
    await db.cronRun.deleteMany({ where: { runDate } });
  }

  beforeAll(async () => {
    execSync("pnpm exec prisma migrate deploy", { stdio: "ignore", env: { ...process.env, DATABASE_URL: url } });
    process.env.DATABASE_URL = url;
    ({ db } = await import("@/lib/db"));
    mod = await import("@/modules/cron/daily");
    await cleanup();
    await db.user.create({ data: { id: ids.user, name: "Owner Uji", email: "cron-itest@example.test", role: "OWNER", emailVerified: true } });
  }, 60_000);

  afterAll(async () => {
    if (!db) return;
    await cleanup();
    await db.$disconnect();
  });

  it("run kedua di hari yang sama dilewati tanpa notifikasi ganda", async () => {
    const first = await mod.runDaily(now);
    const afterFirst = await db.notification.count({ where: { userId: ids.user, title: "Ringkasan pagi" } });
    const second = await mod.runDaily(now);
    const afterSecond = await db.notification.count({ where: { userId: ids.user, title: "Ringkasan pagi" } });
    expect(first.skipped).toBeUndefined();
    expect(second.skipped).toBe(true);
    expect(afterSecond).toBe(afterFirst);
    expect(afterFirst).toBeLessThanOrEqual(1);
    const runs = await db.cronRun.findMany({ where: { runDate } });
    expect(runs).toHaveLength(1);
    expect(runs[0]!.finishedAt).not.toBeNull();
  });
});
