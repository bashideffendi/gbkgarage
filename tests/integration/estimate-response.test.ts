import { execSync } from "node:child_process";
import { PrismaPg } from "@prisma/adapter-pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaClient } from "@/generated/prisma/client";
import { UserFacingError } from "@/lib/errors";
import { applyEstimateResponse, reserveMissingParts } from "@/modules/inspection/store";

// Persetujuan estimasi sebagian + reservasi part (kriteria F2) terhadap Postgres sungguhan.

try {
  process.loadEnvFile();
} catch {
  // CI mengisi env sendiri
}
const url = process.env.DATABASE_URL_TEST;
const usable = !!url && new URL(url).pathname.endsWith("_test");

describe.skipIf(!usable)("respons estimasi", () => {
  let db: PrismaClient;
  const P = "itest_est";
  const ids = {
    customer: `${P}_cus`,
    vehicle: `${P}_veh`,
    category: `${P}_cat`,
    partA: `${P}_pa`,
    partB: `${P}_pb`,
    wo: `${P}_wo`,
    estimate: `${P}_e1`,
    labor: `${P}_i1`,
    itemA: `${P}_i2`,
    itemB: `${P}_i3`,
    declined: `${P}_i4`,
  };

  async function cleanup() {
    await db.stockReservation.deleteMany({ where: { refId: ids.wo } });
    await db.stockMovement.deleteMany({ where: { productId: { in: [ids.partA, ids.partB] } } });
    await db.workOrder.deleteMany({ where: { id: ids.wo } });
    await db.product.deleteMany({ where: { id: { in: [ids.partA, ids.partB] } } });
    await db.productCategory.deleteMany({ where: { id: ids.category } });
    await db.vehicle.deleteMany({ where: { id: ids.vehicle } });
    await db.customer.deleteMany({ where: { id: ids.customer } });
  }

  beforeAll(async () => {
    execSync("pnpm exec prisma migrate deploy", { stdio: "ignore", env: { ...process.env, DATABASE_URL: url } });
    db = new PrismaClient({ adapter: new PrismaPg({ connectionString: url, max: 4 }) });
    await cleanup();
    await db.customer.create({ data: { id: ids.customer, name: "Uji Estimasi", phone: "6281200009997", cardToken: `${P}_${Date.now()}` } });
    await db.vehicle.create({ data: { id: ids.vehicle, customerId: ids.customer, plate: "ZZ9997ZZ", generation: "SIRION-11" } });
    await db.productCategory.create({ data: { id: ids.category, name: "Uji", slug: `${P}-cat` } });
    await db.product.create({ data: { id: ids.partA, sku: "ITEST-PA", name: "Kampas uji", slug: `${P}-pa`, categoryId: ids.category, price: 150_000, onHand: 3 } });
    await db.product.create({ data: { id: ids.partB, sku: "ITEST-PB", name: "Filter uji", slug: `${P}-pb`, categoryId: ids.category, price: 50_000, onHand: 0 } });
    await db.workOrder.create({
      data: {
        id: ids.wo,
        code: "ITEST-0001",
        token: `${P}_token_${"x".repeat(32)}`,
        customerId: ids.customer,
        vehicleId: ids.vehicle,
        odometerIn: 100_000,
        complaint: "Rem bunyi",
        status: "AWAITING_APPROVAL",
      },
    });
    await db.estimate.create({
      data: {
        id: ids.estimate,
        workOrderId: ids.wo,
        round: 1,
        status: "SENT",
        sentAt: new Date(),
        items: {
          create: [
            { id: ids.labor, kind: "LABOR", description: "Jasa ganti kampas", qty: 1, unitPrice: 75_000, priority: "URGENT" },
            { id: ids.itemA, kind: "PART", description: "Kampas uji", qty: 2, unitPrice: 150_000, priority: "URGENT", productId: ids.partA },
            { id: ids.itemB, kind: "PART", description: "Filter uji", qty: 1, unitPrice: 50_000, priority: "RECOMMENDED", productId: ids.partB },
            { id: ids.declined, kind: "LABOR", description: "Spooring", qty: 1, unitPrice: 100_000, priority: "RECOMMENDED" },
          ],
        },
      },
    });
  }, 60_000);

  afterAll(async () => {
    if (!db) return;
    await cleanup();
    await db.$disconnect();
  });

  it("menyetujui sebagian, memesan part yang ada, dan mencatat stok kurang", async () => {
    const out = await db.$transaction((tx) =>
      applyEstimateResponse(tx, {
        estimateId: ids.estimate,
        approvedIds: [ids.labor, ids.itemA, ids.itemB],
        via: "PORTAL",
        responderName: "Budi",
        actorId: null,
        now: new Date(),
      }),
    );
    expect(out.approvedCount).toBe(3);
    expect(out.shortages).toEqual(["Filter uji"]);

    const items = await db.estimateItem.findMany({ where: { estimateId: ids.estimate }, select: { id: true, decision: true } });
    const byId = new Map(items.map((i) => [i.id, i.decision]));
    expect(byId.get(ids.declined)).toBe("DECLINED");
    expect(byId.get(ids.itemA)).toBe("APPROVED");

    const reservations = await db.stockReservation.findMany({ where: { refType: "WORKORDER", refId: ids.wo } });
    expect(reservations).toHaveLength(1);
    expect(reservations[0]).toMatchObject({ productId: ids.partA, qty: 2, status: "ACTIVE" });

    const wo = await db.workOrder.findUniqueOrThrow({ where: { id: ids.wo }, select: { status: true } });
    expect(wo.status).toBe("WAITING_PARTS");
    // Stok fisik belum berubah: hanya dipesan.
    const a = await db.product.findUniqueOrThrow({ where: { id: ids.partA }, select: { onHand: true } });
    expect(a.onHand).toBe(3);
  });

  it("menolak respons kedua untuk estimasi yang sama", async () => {
    await expect(
      db.$transaction((tx) => applyEstimateResponse(tx, { estimateId: ids.estimate, approvedIds: [], via: "PHONE", actorId: null, now: new Date() })),
    ).rejects.toBeInstanceOf(UserFacingError);
  });

  it("memesan part yang kurang setelah stok datang, tanpa dobel", async () => {
    await expect(db.$transaction((tx) => reserveMissingParts(tx, ids.wo, new Date()))).rejects.toBeInstanceOf(UserFacingError);
    await db.product.update({ where: { id: ids.partB }, data: { onHand: 1 } });
    await db.$transaction((tx) => reserveMissingParts(tx, ids.wo, new Date()));
    await db.$transaction((tx) => reserveMissingParts(tx, ids.wo, new Date()));
    const reservations = await db.stockReservation.findMany({ where: { refType: "WORKORDER", refId: ids.wo }, orderBy: { productId: "asc" } });
    expect(reservations.map((r) => [r.productId, r.qty])).toEqual([
      [ids.partA, 2],
      [ids.partB, 1],
    ]);
  });
});
