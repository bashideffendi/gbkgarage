import { PrismaPg } from "@prisma/adapter-pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaClient } from "@/generated/prisma/client";
import { getAvailable, reserve } from "@/lib/stock";
import { acceptPayment } from "@/modules/invoice/store";
import { approveOpnameTx, recordPurchase, startOpname } from "@/modules/inventory/store";
import { ensureOrderInvoice, setShipping } from "@/modules/order/store";

// Kriteria F4: harga modal rata-rata bergerak, kas keluar PURCHASE, opname → mutasi OPNAME, pesanan lunas → stok dikomit.

try {
  process.loadEnvFile();
} catch {
  // CI mengisi env sendiri
}
const url = process.env.DATABASE_URL_TEST;
const usable = !!url && new URL(url).pathname.endsWith("_test");

describe.skipIf(!usable)("inventaris & pesanan", () => {
  let db: PrismaClient;
  const P = "itest_inv4";
  const ids = { sup: `${P}_sup`, cat: `${P}_cat`, part: `${P}_part`, acc: `${P}_acc`, user: `${P}_usr`, customer: `${P}_cus`, order: `${P}_ord` };

  async function cleanup() {
    const purchases = await db.purchase.findMany({ where: { supplierId: ids.sup }, select: { id: true } });
    await db.cashEntry.deleteMany({ where: { accountId: ids.acc } });
    await db.purchase.deleteMany({ where: { id: { in: purchases.map((p) => p.id) } } });
    await db.stockOpnameItem.deleteMany({ where: { productId: ids.part } });
    await db.stockOpname.deleteMany({ where: { actorId: ids.user } });
    const order = await db.order.findUnique({ where: { id: ids.order }, select: { invoiceId: true } });
    await db.orderItem.deleteMany({ where: { orderId: ids.order } });
    await db.order.deleteMany({ where: { id: ids.order } });
    await db.pointEntry.deleteMany({ where: { customerId: ids.customer } });
    await db.invoice.deleteMany({ where: { OR: [{ customerId: ids.customer }, ...(order?.invoiceId ? [{ id: order.invoiceId }] : [])] } });
    await db.stockReservation.deleteMany({ where: { productId: ids.part } });
    await db.stockMovement.deleteMany({ where: { productId: ids.part } });
    await db.product.deleteMany({ where: { id: ids.part } });
    await db.productCategory.deleteMany({ where: { id: ids.cat } });
    await db.supplier.deleteMany({ where: { id: ids.sup } });
    await db.cashAccount.deleteMany({ where: { id: ids.acc } });
    await db.customer.deleteMany({ where: { id: ids.customer } });
  }

  beforeAll(async () => {
    db = new PrismaClient({ adapter: new PrismaPg({ connectionString: url! }) });
    // Opname lain yang masih terbuka di DB test akan memblokir startOpname.
    await db.stockOpname.updateMany({ where: { status: { in: ["OPEN", "SUBMITTED"] } }, data: { status: "CANCELLED" } });
    await cleanup();
    await db.productCategory.create({ data: { id: ids.cat, name: "Itest", slug: `${P}-cat` } });
    await db.product.create({ data: { id: ids.part, sku: `${P}-SKU`, name: "Filter itest", slug: `${P}-part`, categoryId: ids.cat, price: 50_000, costAvg: 30_000, onHand: 0, weightGram: 300 } });
    await db.stockMovement.create({ data: { productId: ids.part, type: "ADJUSTMENT", qty: 10, note: "awal" } });
    await db.product.update({ where: { id: ids.part }, data: { onHand: 10 } });
    await db.supplier.create({ data: { id: ids.sup, name: "Supplier itest" } });
    await db.cashAccount.create({ data: { id: ids.acc, name: "Kas itest", kind: "CASH" } });
    await db.customer.create({ data: { id: ids.customer, name: "Pembeli itest", phone: "6281299990004", cardToken: `${P}_card_token_xxxxxxxxxxxxxxxxxxxxx` } });
  });

  afterAll(async () => {
    await cleanup();
    await db.$disconnect();
  });

  it("pembelian: harga modal rata-rata bergerak, stok + mutasi PURCHASE, kas keluar PURCHASE", async () => {
    const now = new Date();
    const out = await db.$transaction((tx) =>
      recordPurchase(tx, { supplierId: ids.sup, date: now, lines: [{ productId: ids.part, qty: 5, unitCost: 36_000 }, { productId: ids.part, qty: 5, unitCost: 36_000 }], accountId: ids.acc, note: null, actorId: null, now }),
    );
    expect(out.total).toBe(360_000);
    const p = await db.product.findUniqueOrThrow({ where: { id: ids.part }, select: { onHand: true, costAvg: true } });
    // (10 × 30.000 + 10 × 36.000) / 20 = 33.000
    expect(p).toEqual({ onHand: 20, costAvg: 33_000 });
    const items = await db.purchaseItem.findMany({ where: { purchaseId: out.id } });
    expect(items).toHaveLength(1);
    const cash = await db.cashEntry.findMany({ where: { accountId: ids.acc } });
    expect(cash).toEqual([expect.objectContaining({ direction: "OUT", kind: "PURCHASE", amount: 360_000, refId: out.id })]);
    const moves = await db.stockMovement.aggregate({ where: { productId: ids.part }, _sum: { qty: true } });
    expect(moves._sum.qty).toBe(20);
  });

  it("opname: selisih yang disetujui menjadi mutasi OPNAME, mutasi selama hitung tetap terhitung", async () => {
    const actor = await db.user.upsert({ where: { id: ids.user }, update: {}, create: { id: ids.user, name: "Itest", email: `${P}@example.test`, role: "OWNER" } });
    const now = new Date();
    const o = await db.$transaction((tx) => startOpname(tx, { note: null, actorId: actor.id, now }));
    const item = await db.stockOpnameItem.findUniqueOrThrow({ where: { opnameId_productId: { opnameId: o.id, productId: ids.part } } });
    expect(item.systemQty).toBe(20);
    // Rak dihitung 19 saat sistem mencatat 20 (hilang 1), lalu 2 unit terjual sebelum disetujui → akhir 20 − 1 − 2 = 17.
    await db.$transaction(async (tx) => {
      const { adjustStock } = await import("@/lib/stock");
      await adjustStock(tx, { productId: ids.part, qty: -2, type: "SALE", note: "jual saat opname" });
    });
    await db.stockOpnameItem.update({ where: { id: item.id }, data: { countedQty: 19, countedAt: now } });
    await db.stockOpname.update({ where: { id: o.id }, data: { status: "SUBMITTED", submittedAt: now } });
    const res = await db.$transaction((tx) => approveOpnameTx(tx, { opnameId: o.id, actorId: actor.id, now }));
    expect(res.adjusted).toBe(1);
    const p = await db.product.findUniqueOrThrow({ where: { id: ids.part }, select: { onHand: true } });
    expect(p.onHand).toBe(17);
    const opMove = await db.stockMovement.findFirstOrThrow({ where: { productId: ids.part, type: "OPNAME" } });
    expect(opMove.qty).toBe(-1);
    await expect(db.$transaction((tx) => approveOpnameTx(tx, { opnameId: o.id, actorId: actor.id, now }))).rejects.toThrow(/sudah diputuskan/);
    await db.user.delete({ where: { id: actor.id } }).catch(() => undefined);
  });

  it("stok tidak boleh minus: mutasi yang membuat onHand < 0 ditolak dan tidak tercatat", async () => {
    const { adjustStock } = await import("@/lib/stock");
    const before = await db.product.findUniqueOrThrow({ where: { id: ids.part }, select: { onHand: true } });
    const moves = await db.stockMovement.count({ where: { productId: ids.part } });
    await expect(db.$transaction((tx) => adjustStock(tx, { productId: ids.part, qty: -(before.onHand + 1), type: "ADJUSTMENT" }))).rejects.toThrow(/tidak boleh minus/);
    expect((await db.product.findUniqueOrThrow({ where: { id: ids.part }, select: { onHand: true } })).onHand).toBe(before.onHand);
    expect(await db.stockMovement.count({ where: { productId: ids.part } })).toBe(moves);
    await expect(db.$transaction((tx) => reserve(tx, { items: [{ productId: ids.part, qty: before.onHand + 1 }], refType: "ORDER", refId: "itest_none" }))).rejects.toThrow(/tinggal|habis/);
  });

  it("pesanan: ongkir → nota terbit; lunas → reservasi dikomit menjadi SALE dan status Dikemas", async () => {
    const now = new Date();
    const expiresAt = new Date(now.getTime() + 24 * 3600_000);
    await db.order.create({
      data: {
        id: ids.order,
        code: `${P}-T1`,
        token: `${P}_token_xxxxxxxxxxxxxxxxxxxxxxxxxxxx`,
        customerId: ids.customer,
        fulfillment: "SHIP",
        weightGram: 600,
        itemsTotal: 100_000,
        shippingCost: null,
        expiresAt,
        items: { create: [{ productId: ids.part, nameSnapshot: "Filter itest", qty: 2, unitPrice: 50_000 }] },
      },
    });
    await db.$transaction((tx) => reserve(tx, { items: [{ productId: ids.part, qty: 2 }], refType: "ORDER", refId: ids.order, expiresAt }, now));
    expect(await db.$transaction((tx) => ensureOrderInvoice(tx, ids.order, null, now))).toBeNull();
    const user = await db.user.upsert({ where: { id: ids.user }, update: {}, create: { id: ids.user, name: "Itest", email: `${P}@example.test`, role: "OWNER" } });
    const invoiceId = await db.$transaction((tx) => setShipping(tx, { orderId: ids.order, cost: 18_000, courier: "jne", service: "REG", actorId: user.id, now }));
    const inv = await db.invoice.findUniqueOrThrow({ where: { id: invoiceId! }, select: { status: true, total: true, items: { select: { kind: true, unitPrice: true, unitCostSnapshot: true } } } });
    expect(inv.status).toBe("UNPAID");
    expect(inv.total).toBe(118_000);
    expect(inv.items.find((i) => i.kind === "PART")?.unitCostSnapshot).toBeGreaterThan(0);
    expect(inv.items.find((i) => i.kind === "SHIPPING")?.unitPrice).toBe(18_000);
    const before = await db.product.findUniqueOrThrow({ where: { id: ids.part }, select: { onHand: true } });
    expect((await getAvailable(db, [ids.part], now)).get(ids.part)).toBe(before.onHand - 2);

    await db.$transaction(async (tx) => {
      const payment = await tx.payment.create({ data: { invoiceId: invoiceId!, method: "TRANSFER", amount: 118_000, status: "ACCEPTED", accountId: ids.acc, submittedBy: "STAFF" } });
      await acceptPayment(tx, { paymentId: payment.id, invoiceId: invoiceId!, amount: 118_000, accountId: ids.acc, actorId: user.id, code: "itest", now });
    });
    const order = await db.order.findUniqueOrThrow({ where: { id: ids.order }, select: { status: true } });
    expect(order.status).toBe("PROCESSING");
    const after = await db.product.findUniqueOrThrow({ where: { id: ids.part }, select: { onHand: true } });
    expect(after.onHand).toBe(before.onHand - 2);
    const sale = await db.stockMovement.findFirstOrThrow({ where: { productId: ids.part, type: "SALE", refId: ids.order } });
    expect(sale.qty).toBe(-2);
    // Ongkir tidak menghasilkan poin: 100.000 / 10.000 = 10 poin.
    const pts = await db.pointEntry.aggregate({ where: { customerId: ids.customer }, _sum: { delta: true } });
    expect(pts._sum.delta).toBe(10);
  });
});
