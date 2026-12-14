import { execSync } from "node:child_process";
import { PrismaPg } from "@prisma/adapter-pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaClient } from "@/generated/prisma/client";
import { commitReservations, reserve } from "@/lib/stock";
import { acceptPayment, createDraft, issueDraft, recalcDraft, voidInvoiceTx } from "@/modules/invoice/store";

// Kriteria F3: stok dan CashEntry cocok dengan query uji independen setelah alur nota
// (kasir lunas, nota WO dengan part tambahan, pembayaran sebagian, void + stok kembali, nota pengganti).

try {
  process.loadEnvFile();
} catch {
  // CI mengisi env sendiri
}
const url = process.env.DATABASE_URL_TEST;
const usable = !!url && new URL(url).pathname.endsWith("_test");

describe.skipIf(!usable)("buku nota: stok, kas, poin", () => {
  let db: PrismaClient;
  const P = "itest_inv";
  const ids = { customer: `${P}_cus`, vehicle: `${P}_veh`, category: `${P}_cat`, part: `${P}_part`, wo: `${P}_wo`, acc: `${P}_acc`, user: `${P}_usr` };
  const actor = { id: ids.user, role: "OWNER" as const };
  const START = 10;

  async function cleanup() {
    const invs = await db.invoice.findMany({ where: { OR: [{ customerId: ids.customer }, { workOrderId: ids.wo }] }, select: { id: true } });
    await db.cashEntry.deleteMany({ where: { accountId: ids.acc } });
    await db.pointEntry.deleteMany({ where: { customerId: ids.customer } });
    await db.invoice.deleteMany({ where: { id: { in: invs.map((i) => i.id) } } });
    await db.stockReservation.deleteMany({ where: { productId: ids.part } });
    await db.stockMovement.deleteMany({ where: { productId: ids.part } });
    await db.workOrder.deleteMany({ where: { id: ids.wo } });
    await db.product.deleteMany({ where: { id: ids.part } });
    await db.productCategory.deleteMany({ where: { id: ids.category } });
    await db.cashAccount.deleteMany({ where: { id: ids.acc } });
    await db.vehicle.deleteMany({ where: { id: ids.vehicle } });
    await db.customer.deleteMany({ where: { id: ids.customer } });
  }

  /** Query independen: stok = awal + Σ mutasi; saldo akun = Σ masuk − Σ keluar. */
  async function ledger() {
    const [product, moves, cashIn, cashOut, invoices, points] = await Promise.all([
      db.product.findUniqueOrThrow({ where: { id: ids.part }, select: { onHand: true } }),
      db.stockMovement.aggregate({ where: { productId: ids.part }, _sum: { qty: true } }),
      db.cashEntry.aggregate({ where: { accountId: ids.acc, direction: "IN" }, _sum: { amount: true } }),
      db.cashEntry.aggregate({ where: { accountId: ids.acc, direction: "OUT" }, _sum: { amount: true } }),
      db.invoice.findMany({ where: { customerId: ids.customer, status: { not: "VOID" } }, select: { paidTotal: true } }),
      db.pointEntry.aggregate({ where: { customerId: ids.customer }, _sum: { delta: true } }),
    ]);
    return {
      onHand: product.onHand,
      expectedOnHand: START + (moves._sum.qty ?? 0),
      balance: (cashIn._sum.amount ?? 0) - (cashOut._sum.amount ?? 0),
      paidOnLiveInvoices: invoices.reduce((s, i) => s + i.paidTotal, 0),
      points: points._sum.delta ?? 0,
    };
  }

  async function pay(invoiceId: string, amount: number) {
    return db.$transaction(async (tx) => {
      const inv = await tx.invoice.findUniqueOrThrow({ where: { id: invoiceId }, select: { code: true } });
      const p = await tx.payment.create({ data: { invoiceId, method: "CASH", amount, status: "ACCEPTED", accountId: ids.acc, submittedBy: "STAFF" }, select: { id: true } });
      return acceptPayment(tx, { paymentId: p.id, invoiceId, amount, accountId: ids.acc, actorId: null, code: inv.code, now: new Date() });
    });
  }

  async function draftWithPart(source: "COUNTER" | "WORKORDER", qty: number, labor = 0) {
    return db.$transaction(async (tx) => {
      const d = await createDraft(tx, { source, workOrderId: source === "WORKORDER" ? ids.wo : undefined, customerId: ids.customer, actorId: ids.user, now: new Date() });
      await tx.invoiceItem.create({ data: { invoiceId: d.id, kind: "PART", productId: ids.part, description: "Kampas uji", qty, unitPrice: 100_000, sortOrder: 0 } });
      if (labor > 0) await tx.invoiceItem.create({ data: { invoiceId: d.id, kind: "LABOR", description: "Jasa", qty: 1, unitPrice: labor, sortOrder: 1 } });
      await recalcDraft(tx, d.id, "OWNER");
      return d;
    });
  }

  beforeAll(async () => {
    execSync("pnpm exec prisma migrate deploy", { stdio: "ignore", env: { ...process.env, DATABASE_URL: url } });
    db = new PrismaClient({ adapter: new PrismaPg({ connectionString: url, max: 4 }) });
    await cleanup();
    await db.customer.create({ data: { id: ids.customer, name: "Uji Nota", phone: "6281200009996", cardToken: `${P}_${Date.now()}` } });
    await db.vehicle.create({ data: { id: ids.vehicle, customerId: ids.customer, plate: "ZZ9996ZZ", generation: "SIRION-15" } });
    await db.productCategory.create({ data: { id: ids.category, name: "Uji", slug: `${P}-cat` } });
    await db.product.create({ data: { id: ids.part, sku: "ITEST-INV", name: "Kampas uji", slug: `${P}-part`, categoryId: ids.category, price: 100_000, costAvg: 60_000, onHand: START } });
    await db.cashAccount.create({ data: { id: ids.acc, name: "Kas uji", kind: "CASH", sortOrder: 999 } });
    await db.workOrder.create({
      data: { id: ids.wo, code: "ITEST-INV-1", token: `${P}_token_${"y".repeat(32)}`, customerId: ids.customer, vehicleId: ids.vehicle, odometerIn: 1, complaint: "Uji", status: "IN_PROGRESS" },
    });
  });

  afterAll(async () => {
    if (!db) return;
    await cleanup();
    await db.$disconnect();
  });

  it("kasir: stok keluar saat terbit, kas masuk, poin didapat saat lunas", async () => {
    const d = await draftWithPart("COUNTER", 3, 50_000);
    const issued = await db.$transaction((tx) => issueDraft(tx, d.id, actor, new Date()));
    expect(issued).toMatchObject({ total: 350_000, status: "UNPAID" });
    expect(await pay(d.id, 350_000)).toBe("PAID");
    const item = await db.invoiceItem.findFirstOrThrow({ where: { invoiceId: d.id, kind: "PART" }, select: { unitCostSnapshot: true } });
    expect(item.unitCostSnapshot).toBe(60_000);
    const l = await ledger();
    expect(l.onHand).toBe(7);
    expect(l.onHand).toBe(l.expectedOnHand);
    expect(l.balance).toBe(350_000);
    expect(l.balance).toBe(l.paidOnLiveInvoices);
    expect(l.points).toBe(35);
  });

  it("nota WO: part tambahan keluar, bayar sebagian, void mengembalikan stok dan kas", async () => {
    // 2 part dipesan lalu dikomit saat READY.
    await db.$transaction(async (tx) => {
      await reserve(tx, { items: [{ productId: ids.part, qty: 2 }], refType: "WORKORDER", refId: ids.wo });
      await commitReservations(tx, { refType: "WORKORDER", refId: ids.wo, movementType: "WORKORDER", actorId: null });
    });
    await db.workOrder.update({ where: { id: ids.wo }, data: { status: "READY" } });
    expect((await ledger()).onHand).toBe(5);

    // Nota berisi 3 part: 1 tambahan keluar saat terbit.
    const d = await draftWithPart("WORKORDER", 3);
    await db.$transaction((tx) => issueDraft(tx, d.id, actor, new Date()));
    expect(await pay(d.id, 100_000)).toBe("PARTIAL");
    let l = await ledger();
    expect(l.onHand).toBe(4);
    expect(l.onHand).toBe(l.expectedOnHand);
    expect(l.balance).toBe(450_000);
    expect(l.balance).toBe(l.paidOnLiveInvoices);

    // Void + kembalikan stok: 3 part kembali, kas keluar (REFUND), poin tidak berubah (belum lunas).
    await db.$transaction((tx) => voidInvoiceTx(tx, { invoiceId: d.id, reason: "Salah input", returnStock: true, actorId: ids.user, now: new Date() }));
    l = await ledger();
    expect(l.onHand).toBe(7);
    expect(l.onHand).toBe(l.expectedOnHand);
    expect(l.balance).toBe(350_000);
    expect(l.balance).toBe(l.paidOnLiveInvoices);
    expect(l.points).toBe(35);

    // Nota pengganti dengan 2 part: keduanya keluar lagi karena sudah dikembalikan saat void.
    const again = await draftWithPart("WORKORDER", 2);
    await db.$transaction((tx) => issueDraft(tx, again.id, actor, new Date()));
    expect(await pay(again.id, 200_000)).toBe("PAID");
    l = await ledger();
    expect(l.onHand).toBe(5);
    expect(l.onHand).toBe(l.expectedOnHand);
    expect(l.balance).toBe(550_000);
    expect(l.balance).toBe(l.paidOnLiveInvoices);
    expect(l.points).toBe(55);
  });

  it("void nota lunas membalik poin yang didapat", async () => {
    const paid = await db.invoice.findFirstOrThrow({ where: { customerId: ids.customer, source: "COUNTER" }, select: { id: true } });
    await db.$transaction((tx) => voidInvoiceTx(tx, { invoiceId: paid.id, reason: "Retur", returnStock: true, actorId: ids.user, now: new Date() }));
    const l = await ledger();
    expect(l.points).toBe(20);
    expect(l.onHand).toBe(8);
    expect(l.onHand).toBe(l.expectedOnHand);
    expect(l.balance).toBe(200_000);
    expect(l.balance).toBe(l.paidOnLiveInvoices);
  });
});
