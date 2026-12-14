"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { UserFacingError, type ActionResult } from "@/lib/action";
import { audit } from "@/lib/audit";
import { db } from "@/lib/db";
import { nextDocNumber } from "@/lib/doc-number";
import { normalizePhone } from "@/lib/phone";
import { hitRateLimit } from "@/lib/rate-limit";
import { getClientIp } from "@/lib/session";
import { reserve } from "@/lib/stock";
import { deliverPush, notifyRoles } from "@/modules/notify/service";
import { generateToken } from "@/lib/token";
import { getOngkirQuote, pickOption } from "@/lib/ongkir";
import { getCartProducts, type StoreProduct } from "@/modules/catalog/store-queries";
import { checkoutSchema } from "./schema";
import { ensureOrderInvoice } from "./store";
import { computeOrderTotals, isHumanFillTime, normalizeCart, paymentDeadline } from "./service";

// Endpoint publik: honeypot + waktu isi + rate limit per IP (CLAUDE.md aturan 8), lalu transaksi + audit.

const CHECKOUT_LIMIT_PER_HOUR = 10;

/** Isi keranjang terbaru dari server. Publik, hanya field toko (tanpa harga modal). */
export async function loadCart(ids: unknown): Promise<ActionResult<StoreProduct[]>> {
  const parsed = z.array(z.string().min(1).max(64)).max(50).safeParse(ids);
  if (!parsed.success) return { ok: false, error: "Isi keranjang tidak terbaca. Muat ulang halaman." };
  try {
    return { ok: true, data: await getCartProducts(parsed.data) };
  } catch (error) {
    console.error("[cart]", error);
    return { ok: false, error: "Keranjang belum bisa dimuat. Coba lagi sebentar lagi." };
  }
}

export async function placeOrder(input: unknown): Promise<ActionResult<{ token: string; code: string }>> {
  const parsed = checkoutSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: "Periksa lagi isian yang ditandai.",
      fieldErrors: z.flattenError(parsed.error).fieldErrors as Record<string, string[] | undefined>,
    };
  }
  const data = parsed.data;
  // Bot: jangan beri petunjuk apa yang salah.
  if (data.website !== "" || !isHumanFillTime(data.startedAt)) {
    return { ok: false, error: "Pesanan belum bisa dikirim. Muat ulang halaman lalu coba lagi." };
  }

  try {
    const ip = await getClientIp();
    if (!(await hitRateLimit("checkout", ip, CHECKOUT_LIMIT_PER_HOUR, 3600))) {
      return { ok: false, error: "Terlalu banyak pesanan dari jaringan ini. Coba lagi dalam satu jam." };
    }

    const phone = normalizePhone(data.phone);
    if (!phone) return { ok: false, error: "Periksa lagi isian yang ditandai.", fieldErrors: { phone: ["Nomor HP belum benar."] } };
    const items = normalizeCart(data.items);
    const now = new Date();
    const expiresAt = paymentDeadline(now);

    // Ongkir pilihan pelanggan diverifikasi ulang ke tarif server (dari cache 24 jam). Kalau tidak cocok, admin yang mengisi.
    let shipping: { cost: number; courier: string; service: string } | null = null;
    if (data.fulfillment === "SHIP" && data.courier && data.courierService) {
      const products = await getCartProducts(items.map((i) => i.productId));
      const weight = items.reduce((sum, i) => sum + i.qty * (products.find((p) => p.id === i.productId)?.weightGram ?? 0), 0);
      const option = pickOption(await getOngkirQuote(data.city, weight, now), data.courier, data.courierService);
      if (!option) return { ok: false, error: "Tarif ongkir berubah. Tekan Cek ongkir lagi lalu pilih kurir." };
      shipping = { cost: option.cost, courier: option.courier, service: option.service };
    }

    const result = await db.$transaction(async (tx) => {
      // Harga dan berat selalu dari DB, bukan dari browser.
      const products = await tx.product.findMany({
        where: { id: { in: items.map((i) => i.productId) }, active: true, showInStore: true },
        select: { id: true, name: true, price: true, weightGram: true },
      });
      const byId = new Map(products.map((p) => [p.id, p]));
      const lines = items.map((item) => {
        const product = byId.get(item.productId);
        if (!product) throw new UserFacingError("Ada produk yang sudah tidak dijual. Hapus dari keranjang lalu coba lagi.");
        return { ...item, name: product.name, unitPrice: product.price, weightGram: product.weightGram };
      });
      const shippingCost = data.fulfillment === "PICKUP" ? 0 : (shipping?.cost ?? null);
      const totals = computeOrderTotals(lines, shippingCost);

      const customer = await tx.customer.upsert({
        where: { phone },
        update: {},
        create: { name: data.name, phone, source: "WEBSITE", cardToken: generateToken() },
        select: { id: true },
      });

      const code = await nextDocNumber(tx, "T", now);
      const token = generateToken();
      const order = await tx.order.create({
        data: {
          code,
          token,
          customerId: customer.id,
          fulfillment: data.fulfillment,
          address:
            data.fulfillment === "SHIP"
              ? { recipient: data.name, address: data.address, city: data.city, postalCode: data.postalCode || null }
              : undefined,
          weightGram: totals.weightGram,
          itemsTotal: totals.itemsTotal,
          // Ambil di bengkel: tanpa ongkir. Kirim: dari cek ongkir, atau diisi admin sebelum pelanggan membayar (SPEC 6.7, T5).
          shippingCost,
          courier: shipping?.courier ?? null,
          courierService: shipping?.service ?? null,
          expiresAt,
          notes: data.notes || null,
          items: {
            create: lines.map((l) => ({ productId: l.productId, nameSnapshot: l.name, qty: l.qty, unitPrice: l.unitPrice })),
          },
        },
        select: { id: true },
      });

      await reserve(tx, { items, refType: "ORDER", refId: order.id, expiresAt }, now);
      // Total sudah pasti → nota langsung terbit supaya pelanggan bisa bayar dan unggah bukti.
      await ensureOrderInvoice(tx, order.id, null, now);

      const note = await notifyRoles(tx, ["OWNER", "ADMIN"], { title: `Pesanan baru ${code}`, body: `${lines.length} jenis part`, href: `/admin/pesanan` });

      await audit(tx, {
        actorId: null,
        action: "order.create",
        entity: "order",
        entityId: order.id,
        diff: { code, fulfillment: data.fulfillment, itemsTotal: totals.itemsTotal, shippingCost, lines: lines.length },
        ip,
      });
      return { token, code, note };
    });
    await deliverPush(result.note);

    // Status stok di halaman toko (ISR) ikut diperbarui.
    revalidatePath("/toko");
    revalidatePath("/toko/p/[slug]", "page");
    revalidatePath("/");
    return { ok: true, data: { token: result.token, code: result.code } };
  } catch (error) {
    if (error instanceof UserFacingError) return { ok: false, error: error.message };
    console.error("[checkout]", error);
    return { ok: false, error: "Pesanan belum tersimpan karena gangguan di server. Coba lagi." };
  }
}
