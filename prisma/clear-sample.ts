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
    return { bookings: bookings.count, orders: orders.count, orderItems: orderItems.count, products: products.count, vehicles: vehicles.count, customers: customers.count, users: users.count, services: services.count };
  });
  console.log("Data contoh dihapus:", result);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
