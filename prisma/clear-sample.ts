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
    // File di bucket untuk media ini ikut terhapus oleh pembersihan media yatim (cron harian).
    await tx.media.updateMany({ where: { ownerType: "workorder", ownerId: { in: woIds } }, data: { confirmedAt: null, ownerId: null, ownerType: null } });
    const workOrders = await tx.workOrder.deleteMany({ where: { id: { in: woIds } } });
    // Pesanan contoh dan stok contoh dulu, karena merujuk ke produk/pelanggan contoh.
    const sampleProducts = { productId: sample };
    const orderItems = await tx.orderItem.deleteMany({ where: { OR: [{ productId: sample }, { order: { customerId: sample } }] } });
    const orders = await tx.order.deleteMany({ where: { OR: [{ customerId: sample }, { items: { none: {} } }] } });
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
    // Rekening contoh dihapus kalau sudah tidak dipakai. "Kas Tunai" (smp_acc_kas) sengaja dipertahankan: kasir butuh akun tunai.
    await tx.cashAccount.deleteMany({ where: { id: sample, NOT: { id: "smp_acc_kas" }, entries: { none: {} } } });
    return { invoices: invoices.count, cashEntries: cash.count, workOrders: workOrders.count, bookings: bookings.count, orders: orders.count, orderItems: orderItems.count, products: products.count, vehicles: vehicles.count, customers: customers.count, users: users.count, services: services.count };
  });
  console.log("Data contoh dihapus:", result);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
