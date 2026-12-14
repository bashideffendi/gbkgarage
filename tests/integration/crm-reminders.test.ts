import { execSync } from "node:child_process";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

// Kriteria F6: cron dijalankan dua kali berturut-turut tanpa duplikat (pengingat & ulasan).
// Data uji di tahun 2031 supaya terpisah dari seed (riwayat contoh jauh lebih tua → tidak masuk jendela).

try {
  process.loadEnvFile();
} catch {
  // CI mengisi env sendiri
}
const url = process.env.DATABASE_URL_TEST;
const usable = !!url && new URL(url).pathname.endsWith("_test");

describe.skipIf(!usable)("pengingat CRM idempoten", () => {
  const P = "itest_crm6";
  const now = new Date("2031-07-10T00:00:00Z"); // 07.00 WIB
  const at = (d: string, h = "03:00") => new Date(`${d}T${h}:00Z`);
  const ids = { cus: `${P}_cus`, opt: `${P}_opt`, vA: `${P}_va`, vB: `${P}_vb`, vC: `${P}_vc`, vD: `${P}_vd` };
  const cusIds = [ids.cus, ids.opt];
  let db: typeof import("@/lib/db").db;
  let gen: typeof import("@/modules/crm/reminders").generateReminders;

  async function cleanup() {
    await db.review.deleteMany({ where: { customerId: { in: cusIds } } });
    await db.serviceReminder.deleteMany({ where: { customerId: { in: cusIds } } });
    await db.workOrder.deleteMany({ where: { customerId: { in: cusIds } } });
    await db.vehicle.deleteMany({ where: { customerId: { in: cusIds } } });
    await db.customer.deleteMany({ where: { id: { in: cusIds } } });
  }
  const wo = (n: number, vehicleId: string, customerId: string, d: string, extra: Record<string, unknown> = {}) =>
    db.workOrder.create({
      data: {
        id: `${P}_wo${n}`, code: `${P}-W${n}`, token: `${P}_wo${n}_token_xxxxxxxxxxxxxxxxxxxxxxx`, customerId, vehicleId, odometerIn: 10_000 * n, complaint: "uji",
        status: "DONE", createdAt: at(d, "01:00"), startedAt: at(d, "02:00"), readyAt: at(d, "05:00"), pickedUpAt: at(d, "08:00"), ...extra,
      },
    });

  beforeAll(async () => {
    execSync("pnpm exec prisma migrate deploy", { stdio: "ignore", env: { ...process.env, DATABASE_URL: url } });
    process.env.DATABASE_URL = url;
    ({ db } = await import("@/lib/db"));
    ({ generateReminders: gen } = await import("@/modules/crm/reminders"));
    await cleanup();
    await db.customer.create({ data: { id: ids.cus, name: "Budi Santoso", phone: "6281299996001", cardToken: `${P}_card_token_xxxxxxxxxxxxxxxxxxxx` } });
    await db.customer.create({ data: { id: ids.opt, name: "Tidak Mau WA", phone: "6281299996002", waOptOut: true, cardToken: `${P}_card2_token_xxxxxxxxxxxxxxxxxxx` } });
    const veh = (id: string, customerId: string, plate: string, lastServiceAt?: Date) =>
      db.vehicle.create({ data: { id, customerId, plate, generation: "SIRION-11", year: 2012, transmission: "MT", lastServiceAt } });
    // A: servis terakhir 12 Jan → jatuh tempo 12 Jul (dalam 7 hari) → PERIODIC.
    await veh(ids.vA, ids.cus, "AD6001ZZ", at("2031-01-12"));
    await wo(1, ids.vA, ids.cus, "2031-01-12");
    // B: diambil 6 Jul (H+4) → FOLLOW_UP + ulasan AWAITING.
    await veh(ids.vB, ids.cus, "AD6002ZZ", at("2031-07-06"));
    await wo(2, ids.vB, ids.cus, "2031-07-06");
    // C: estimasi ditolak 8 Jun (32 hari lalu), belum kembali → DECLINED_WORK.
    await veh(ids.vC, ids.cus, "AD6003ZZ", at("2031-06-08"));
    await wo(3, ids.vC, ids.cus, "2031-06-08", {
      estimates: { create: { round: 1, status: "RESPONDED", sentAt: at("2031-06-08", "03:00"), respondedAt: at("2031-06-08", "04:00"), items: { create: { kind: "LABOR", description: "Ganti shock depan", unitPrice: 900_000, decision: "DECLINED" } } } },
    });
    // D: pelanggan tidak mau WA → tidak ada pengingat, tapi ulasan tetap dibuat (link bisa diberikan langsung).
    await veh(ids.vD, ids.opt, "AD6004ZZ", at("2031-07-06"));
    await wo(4, ids.vD, ids.opt, "2031-07-06");
  }, 60_000);

  afterAll(async () => {
    if (!db) return;
    if (!process.env.KEEP) await cleanup();
    await db.$disconnect();
  });

  it("run pertama membuat antrean yang benar, run kedua tidak membuat apa pun", async () => {
    const first = await gen(now);
    expect(first).toMatchObject({ periodic: 1, followUp: 1, declined: 1, reviews: 2 });
    const rows = await db.serviceReminder.findMany({ where: { customerId: { in: cusIds } }, select: { kind: true, vehicleId: true, dueDate: true, status: true } });
    expect(rows.map((r) => `${r.kind}:${r.vehicleId}`).sort()).toEqual([`DECLINED_WORK:${ids.vC}`, `FOLLOW_UP:${ids.vB}`, `PERIODIC:${ids.vA}`].sort());
    expect(rows.every((r) => r.status === "QUEUED")).toBe(true);
    const periodic = rows.find((r) => r.kind === "PERIODIC")!;
    expect(periodic.dueDate.toISOString()).toBe("2031-07-11T17:00:00.000Z"); // 12 Jul 00.00 WIB

    const second = await gen(now);
    expect(second).toMatchObject({ periodic: 0, followUp: 0, declined: 0, reviews: 0 });
    expect(await db.serviceReminder.count({ where: { customerId: { in: cusIds } } })).toBe(3);
    expect(await db.review.count({ where: { customerId: { in: cusIds } } })).toBe(2);
    const review = await db.review.findFirstOrThrow({ where: { workOrderId: `${P}_wo2` } });
    expect(review.status).toBe("AWAITING");
    expect(review.token.length).toBeGreaterThanOrEqual(32);
  });

  it("pengingat berkala tertutup otomatis saat kendaraan sudah servis lagi", async () => {
    await wo(5, ids.vA, ids.cus, "2031-07-10", { status: "IN_PROGRESS", createdAt: new Date(now.getTime() + 60_000), pickedUpAt: null });
    const run = await gen(new Date(now.getTime() + 3_600_000));
    expect(run.closed).toBeGreaterThanOrEqual(1);
    const r = await db.serviceReminder.findFirstOrThrow({ where: { vehicleId: ids.vA, kind: "PERIODIC" } });
    expect(r.status).toBe("BOOKED");
    // Dan run berikutnya tidak membuat pengingat berkala baru untuk kendaraan yang sedang diservis.
    expect((await gen(new Date(now.getTime() + 7_200_000))).periodic).toBe(0);
  });
});
