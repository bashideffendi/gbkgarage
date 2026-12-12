import { db } from "@/lib/db";
import { isTokenShape } from "@/lib/token";
import { effectiveOrderStatus, isOrderLinkActive } from "./service";
import type { OrderStatusKey } from "@/lib/labels";

export type PublicOrder = {
  code: string;
  status: OrderStatusKey;
  fulfillment: "SHIP" | "PICKUP";
  customerName: string;
  address: { recipient: string; address: string; city: string; postalCode: string | null } | null;
  itemsTotal: number;
  shippingCost: number | null;
  weightGram: number;
  expiresAt: Date;
  trackingNumber: string | null;
  createdAt: Date;
  notes: string | null;
  items: Array<{ name: string; qty: number; unitPrice: number; imageUrl: string | null; slug: string }>;
};

/** Pesanan untuk halaman /o/[token]. Token salah bentuk, tidak ada, atau kedaluwarsa → null. */
export async function getOrderByToken(token: string, now = new Date()): Promise<PublicOrder | null> {
  if (!isTokenShape(token)) return null;
  const order = await db.order.findUnique({
    where: { token },
    select: {
      code: true,
      status: true,
      fulfillment: true,
      address: true,
      itemsTotal: true,
      shippingCost: true,
      weightGram: true,
      expiresAt: true,
      trackingNumber: true,
      closedAt: true,
      createdAt: true,
      notes: true,
      customer: { select: { name: true } },
      items: {
        orderBy: { id: "asc" },
        take: 50,
        select: { nameSnapshot: true, qty: true, unitPrice: true, product: { select: { imageUrl: true, slug: true } } },
      },
    },
  });
  if (!order || !isOrderLinkActive(order, now)) return null;
  const address = order.address as PublicOrder["address"];
  return {
    code: order.code,
    status: effectiveOrderStatus(order.status, order.expiresAt, now),
    fulfillment: order.fulfillment,
    customerName: order.customer.name,
    address: order.fulfillment === "SHIP" ? address : null,
    itemsTotal: order.itemsTotal,
    shippingCost: order.shippingCost,
    weightGram: order.weightGram,
    expiresAt: order.expiresAt,
    trackingNumber: order.trackingNumber,
    createdAt: order.createdAt,
    notes: order.notes,
    items: order.items.map((i) => ({
      name: i.nameSnapshot,
      qty: i.qty,
      unitPrice: i.unitPrice,
      imageUrl: i.product.imageUrl,
      slug: i.product.slug,
    })),
  };
}

