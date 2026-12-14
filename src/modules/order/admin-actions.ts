"use server";

import { revalidatePath } from "next/cache";
import { runAction, UserFacingError, type ActionResult } from "@/lib/action";
import { formatRupiah } from "@/lib/money";
import { can } from "@/lib/rbac";
import { release } from "@/lib/stock";
import { voidInvoiceTx } from "@/modules/invoice/store";
import { cancelOrderSchema, orderIdSchema, setShippingSchema, shipOrderSchema } from "./schema";
import { lockOrder, setShipping } from "./store";

// Admin pesanan toko (SPEC 6.7). Semua mutasi: Zod → izin → transaksi → audit.

/** Isi/ubah ongkir pesanan kirim. Nota pesanan terbit ulang dan batas bayar dihitung ulang 24 jam. */
export async function setOrderShipping(input: unknown): Promise<ActionResult<null>> {
  const res = await runAction({
    input,
    schema: setShippingSchema,
    permission: "order.manage",
    run: async ({ tx, data, user }) => {
      await setShipping(tx, { orderId: data.orderId, cost: data.cost, courier: data.courier.toLowerCase() || null, service: data.courierService || null, actorId: user.id, now: new Date() });
      return { result: null, audit: { action: "order.shipping", entity: "order", entityId: data.orderId, diff: { cost: data.cost, courier: data.courier, service: data.courierService } } };
    },
  });
  if (res.ok) revalidateOrders();
  return res;
}

/** Dikemas → Dikirim. Nomor resi wajib. */
export async function shipOrder(input: unknown): Promise<ActionResult<null>> {
  const res = await runAction({
    input,
    schema: shipOrderSchema,
    permission: "order.manage",
    run: async ({ tx, data }) => {
      const order = await lockOrder(tx, data.orderId);
      if (order.fulfillment !== "SHIP") throw new UserFacingError("Pesanan ini diambil di bengkel.");
      if (order.status !== "PROCESSING" && order.status !== "SHIPPED") throw new UserFacingError("Pesanan belum lunas atau sudah selesai.");
      await tx.order.update({
        where: { id: order.id },
        data: { status: "SHIPPED", trackingNumber: data.trackingNumber, courier: data.courier.toLowerCase() || order.courier, shippedAt: new Date() },
      });
      return { result: null, audit: { action: "order.ship", entity: "order", entityId: order.id, diff: { trackingNumber: data.trackingNumber, previous: order.status } } };
    },
  });
  if (res.ok) revalidateOrders();
  return res;
}

/** Dikemas → Siap diambil (ambil di bengkel). */
export async function markOrderReady(input: unknown): Promise<ActionResult<null>> {
  const res = await runAction({
    input,
    schema: orderIdSchema,
    permission: "order.manage",
    run: async ({ tx, data }) => {
      const order = await lockOrder(tx, data.orderId);
      if (order.fulfillment !== "PICKUP") throw new UserFacingError("Pesanan ini dikirim ke alamat.");
      if (order.status !== "PROCESSING") throw new UserFacingError("Pesanan belum lunas atau sudah siap.");
      await tx.order.update({ where: { id: order.id }, data: { status: "READY_FOR_PICKUP" } });
      return { result: null, audit: { action: "order.ready", entity: "order", entityId: order.id } };
    },
  });
  if (res.ok) revalidateOrders();
  return res;
}

/** Dikirim/Siap diambil → Selesai. Link /o/ tetap berlaku 30 hari setelahnya. */
export async function completeOrder(input: unknown): Promise<ActionResult<null>> {
  const res = await runAction({
    input,
    schema: orderIdSchema,
    permission: "order.manage",
    run: async ({ tx, data }) => {
      const order = await lockOrder(tx, data.orderId);
      if (order.status !== "SHIPPED" && order.status !== "READY_FOR_PICKUP") throw new UserFacingError("Pesanan belum dikirim atau belum siap diambil.");
      await tx.order.update({ where: { id: order.id }, data: { status: "COMPLETED", closedAt: new Date() } });
      return { result: null, audit: { action: "order.complete", entity: "order", entityId: order.id } };
    },
  });
  if (res.ok) revalidateOrders();
  return res;
}

/**
 * Batalkan pesanan. Sebelum lunas (ADMIN/OWNER): reservasi dilepas, nota dibatalkan.
 * Sesudah lunas hanya OWNER: nota di-void (uang dicatat REFUND) dan barang kembali ke stok.
 */
export async function cancelOrder(input: unknown): Promise<ActionResult<null>> {
  const res = await runAction({
    input,
    schema: cancelOrderSchema,
    permission: "order.manage",
    run: async ({ tx, data, user }) => {
      const order = await lockOrder(tx, data.orderId);
      const now = new Date();
      const paid = order.status === "PROCESSING" || order.status === "READY_FOR_PICKUP" || order.status === "SHIPPED";
      if (order.status === "COMPLETED" || order.status === "CANCELLED" || order.status === "EXPIRED") throw new UserFacingError("Pesanan ini sudah ditutup.");
      if (order.status === "SHIPPED") throw new UserFacingError("Barang sudah dikirim. Selesaikan retur lewat nota.");
      if (paid && !can(user.role, "invoice.void")) throw new UserFacingError("Pesanan yang sudah lunas hanya bisa dibatalkan Pemilik.");
      let refunded = 0;
      if (order.invoiceId) {
        const inv = await tx.invoice.findUniqueOrThrow({ where: { id: order.invoiceId }, select: { status: true, paidTotal: true } });
        if (inv.status !== "VOID") {
          refunded = inv.paidTotal;
          await voidInvoiceTx(tx, { invoiceId: order.invoiceId, reason: `Pesanan dibatalkan: ${data.reason}`, returnStock: paid, actorId: user.id, now });
        }
      }
      if (!paid) await release(tx, "ORDER", order.id);
      await tx.order.update({ where: { id: order.id }, data: { status: "CANCELLED", closedAt: now, rejectReason: null } });
      return {
        result: null,
        audit: { action: "order.cancel", entity: "order", entityId: order.id, diff: { reason: data.reason, previous: order.status, refunded: refunded ? formatRupiah(refunded) : null } },
      };
    },
  });
  if (res.ok) {
    revalidateOrders();
    revalidatePath("/toko");
  }
  return res;
}

function revalidateOrders() {
  revalidatePath("/admin/pesanan");
  revalidatePath("/admin/pesanan/[id]", "page");
  revalidatePath("/admin/nota");
  revalidatePath("/admin");
}
