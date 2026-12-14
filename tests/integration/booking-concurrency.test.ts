import { execSync } from "node:child_process";
import { PrismaPg } from "@prisma/adapter-pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaClient } from "@/generated/prisma/client";
import { UserFacingError } from "@/lib/errors";
import { wibToUtc } from "@/lib/date";
import { SLOT_TAKEN_MESSAGE, insertBooking, lockSlotAndAssertCapacity } from "@/modules/booking/store";
import { schedule } from "../../prisma/seed/sample/settings";

// Uji konkurensi slot (SPEC 6.2, kriteria F1) terhadap Postgres sungguhan.
// Hanya jalan kalau DATABASE_URL_TEST diisi dan nama DB berakhiran _test.

try {
  process.loadEnvFile();
} catch {
  // CI mengisi env sendiri
}
const url = process.env.DATABASE_URL_TEST;
const usable = !!url && new URL(url).pathname.endsWith("_test");

describe.skipIf(!usable)("konkurensi slot booking", () => {
  let db: PrismaClient;
  // Jauh di masa depan supaya tidak bentrok dengan data seed atau e2e.
  const start = wibToUtc("2031-06-02", "09:00");
  const ids = { customer: "itest_cus", vehicle: "itest_veh" };

  async function cleanup() {
    await db.booking.deleteMany({ where: { customerId: ids.customer } });
    await db.vehicle.deleteMany({ where: { id: ids.vehicle } });
    await db.customer.deleteMany({ where: { id: ids.customer } });
  }

  beforeAll(async () => {
    execSync("pnpm exec prisma migrate deploy", { stdio: "ignore", env: { ...process.env, DATABASE_URL: url } });
    db = new PrismaClient({ adapter: new PrismaPg({ connectionString: url, max: 10 }) });
    await cleanup();
    await db.customer.create({ data: { id: ids.customer, name: "Uji Konkurensi", phone: "6281200009998", cardToken: `itest_${Date.now()}` } });
    await db.vehicle.create({ data: { id: ids.vehicle, customerId: ids.customer, plate: "ZZ9998ZZ", generation: "SIRION-15" } });
  }, 60_000);

  afterAll(async () => {
    if (!db) return;
    await cleanup();
    await db.$disconnect();
  });

  function attempt() {
    return db.$transaction(async (tx) => {
      await lockSlotAndAssertCapacity(tx, { start, schedule });
      // Jeda kecil supaya transaksi benar-benar tumpang tindih.
      await tx.$executeRaw`SELECT pg_sleep(0.05)`;
      return insertBooking(tx, {
        customerId: ids.customer,
        vehicleId: ids.vehicle,
        start,
        slotMinutes: 60,
        serviceItemIds: [],
        complaint: null,
        source: "WEBSITE",
        confirmed: false,
        now: new Date(),
      });
    });
  }

  it("lima permintaan bersamaan untuk kapasitas 2: tepat dua berhasil", async () => {
    const results = await Promise.allSettled(Array.from({ length: 5 }, attempt));
    const ok = results.filter((r) => r.status === "fulfilled");
    const rejected = results.filter((r): r is PromiseRejectedResult => r.status === "rejected");
    expect(ok).toHaveLength(schedule.capacityPerSlot);
    expect(rejected).toHaveLength(5 - schedule.capacityPerSlot);
    for (const r of rejected) {
      expect(r.reason).toBeInstanceOf(UserFacingError);
      expect((r.reason as Error).message).toBe(SLOT_TAKEN_MESSAGE);
    }
    expect(await db.booking.count({ where: { slotStart: start } })).toBe(schedule.capacityPerSlot);
  }, 30_000);

  it("slot dari booking yang dibatalkan bisa dipakai lagi", async () => {
    const first = await db.booking.findFirstOrThrow({ where: { slotStart: start }, select: { id: true } });
    await db.booking.update({ where: { id: first.id }, data: { status: "CANCELLED" } });
    await expect(attempt()).resolves.toMatchObject({ code: expect.stringMatching(/^B\d{4}-\d{4}$/) });
    await expect(attempt()).rejects.toThrow(SLOT_TAKEN_MESSAGE);
  }, 30_000);
});
