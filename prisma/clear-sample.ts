import "./load-env";
import { db } from "@/lib/db";

// Hapus semua baris contoh (ID "smp_") sebelum memakai data asli (SPEC 12.1, docs/GO-LIVE.md).
// Akun OWNER dan Setting tidak disentuh. Tambahkan tabel baru di sini setiap fase.

if (!process.argv.includes("--yes")) {
  console.error("Ini menghapus semua data contoh secara permanen. Jalankan ulang dengan: pnpm db:clear-sample -- --yes");
  process.exit(1);
}

const sample = { startsWith: "smp_" };

async function main() {
  const result = await db.$transaction(async (tx) => {
    // Transaksi bengkel milik pelanggan/kendaraan/produk contoh: nota (+pembayaran, kas, poin) lalu WO.
    const sampleWos = await tx.workOrder.findMany({ where: { OR: [{ customerId: sample }, { vehicleId: sample }] }, select: { id: true } });
    const woIds = sampleWos.map((w) => w.id);
    const sampleInvoices = await tx.invoice.findMany({
      where: { OR: [{ customerId: sample }, { workOrderId: { in: woIds } }, { items: { some: { productId: sample } } }] },
      select: { id: true, payments: { select: { id: true } } },
    });
    const invoiceIds = sampleInvoices.map((i) => i.id);
    const paymentIds = sampleInvoices.flatMap((i) => i.payments.map((p) => p.id));
    const cash = await tx.cashEntry.deleteMany({ where: { OR: [{ refId: { in: paymentIds } }, { id: sample }, { accountId: sample, kind: { in: ["PAYMENT", "REFUND"] } }] } });
    await tx.pointEntry.deleteMany({ where: { OR: [{ customerId: sample }, { invoiceId: { in: invoiceIds } }] } });
    await tx.order.updateMany({ where: { invoiceId: { in: invoiceIds } }, data: { invoiceId: null } });
    const invoices = await tx.invoice.deleteMany({ where: { id: { in: invoiceIds } } });
    await tx.stockReservation.deleteMany({ where: { refType: "WORKORDER", refId: { in: woIds } } });
    // SDM (F7): penggajian/kasbon/absensi karyawan contoh (kas PAYROLL contoh ber-ID smp_ ikut terhapus di bawah).
    const sampleEmployees = { employeeId: sample };
    await tx.cashAdvance.deleteMany({ where: sampleEmployees });
    const payrolls = await tx.payroll.findMany({ where: sampleEmployees, select: { id: true } });
    await tx.cashEntry.deleteMany({ where: { kind: "PAYROLL", refId: { in: payrolls.map((p) => p.id) } } });
    await tx.payroll.deleteMany({ where: sampleEmployees });
    await tx.attendance.deleteMany({ where: sampleEmployees });
    await tx.employee.deleteMany({ where: { id: sample } });
    // CRM (F6): ulasan & pengingat contoh. Kampanye yang penerimanya habis ikut dihapus.
    const reviews = await tx.review.deleteMany({ where: { OR: [{ customerId: sample }, { workOrderId: { in: woIds } }] } });
    await tx.serviceReminder.deleteMany({ where: { OR: [{ customerId: sample }, { vehicleId: sample }, { workOrderId: { in: woIds } }] } });
    await tx.campaignRecipient.deleteMany({ where: { customerId: sample } });
    await tx.campaign.deleteMany({ where: { recipients: { none: {} } } });
    // File di bucket untuk media ini ikut terhapus oleh pembersihan media yatim (cron harian).
    await tx.media.updateMany({ where: { ownerType: "workorder", ownerId: { in: woIds } }, data: { confirmedAt: null, ownerId: null, ownerType: null } });
    const workOrders = await tx.workOrder.deleteMany({ where: { id: { in: woIds } } });
    // Pesanan contoh dan stok contoh dulu, karena merujuk ke produk/pelanggan contoh.
    const sampleProducts = { productId: sample };
    const orderItems = await tx.orderItem.deleteMany({ where: { OR: [{ productId: sample }, { order: { customerId: sample } }] } });
    const orders = await tx.order.deleteMany({ where: { OR: [{ customerId: sample }, { items: { none: {} } }] } });
    // Pembelian dari supplier contoh atau berisi produk contoh (+kas keluarnya), opname yang memuat produk contoh.
    const samplePurchases = await tx.purchase.findMany({ where: { OR: [{ supplierId: sample }, { items: { some: { productId: sample } } }] }, select: { id: true } });
    const purchaseIds = samplePurchases.map((p) => p.id);
    await tx.cashEntry.deleteMany({ where: { kind: "PURCHASE", refId: { in: purchaseIds } } });
    const purchases = await tx.purchase.deleteMany({ where: { id: { in: purchaseIds } } });
    await tx.stockOpnameItem.deleteMany({ where: sampleProducts });
    await tx.stockOpname.deleteMany({ where: { items: { none: {} } } });
    await tx.supplier.deleteMany({ where: { id: sample, purchases: { none: {} } } });
    await tx.ongkirCache.deleteMany({});
    await tx.media.updateMany({ where: { ownerType: "order", ownerId: { notIn: (await tx.order.findMany({ select: { id: true } })).map((o) => o.id) } }, data: { confirmedAt: null, ownerId: null, ownerType: null } });
    await tx.stockReservation.deleteMany({ where: sampleProducts });
    await tx.stockMovement.deleteMany({ where: sampleProducts });
    const products = await tx.product.deleteMany({ where: { id: sample } });
    await tx.productCategory.deleteMany({ where: { id: sample, products: { none: {} } } });
    // Booking dan log WA milik pelanggan/kendaraan contoh.
    const bookings = await tx.booking.deleteMany({ where: { OR: [{ customerId: sample }, { vehicleId: sample }] } });
    await tx.waLog.deleteMany({ where: { customerId: sample } });
    const vehicles = await tx.vehicle.deleteMany({ where: { id: sample } });
    const customers = await tx.customer.deleteMany({ where: { id: sample } });
    const users = await tx.user.deleteMany({ where: { id: sample } });
    const services = await tx.serviceItem.deleteMany({ where: { id: sample } });
    // Pengeluaran contoh (kas keluarnya ber-ID smp_ sudah terhapus di atas) dan kategori contoh yang tidak dipakai lagi.
    const expenses = await tx.expense.deleteMany({ where: { id: sample } });
    await tx.cashEntry.deleteMany({ where: { id: sample } });
    await tx.expenseCategory.deleteMany({ where: { id: sample, expenses: { none: {} } } });
    // Rekening contoh dihapus kalau sudah tidak dipakai. "Kas Tunai" (smp_acc_kas) sengaja dipertahankan: kasir butuh akun tunai.
    await tx.cashAccount.deleteMany({ where: { id: sample, NOT: { id: "smp_acc_kas" }, entries: { none: {} } } });
    return { reviews: reviews.count, expenses: expenses.count, purchases: purchases.count, invoices: invoices.count, cashEntries: cash.count, workOrders: workOrders.count, bookings: bookings.count, orders: orders.count, orderItems: orderItems.count, products: products.count, vehicles: vehicles.count, customers: customers.count, users: users.count, services: services.count };
  });
  console.log("Data contoh dihapus:", result);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
