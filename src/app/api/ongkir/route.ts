import { NextResponse } from "next/server";
import { z } from "zod";
import { getOngkirQuote } from "@/lib/ongkir";
import { hitRateLimit } from "@/lib/rate-limit";
import { getClientIp } from "@/lib/session";
import { getCartProducts } from "@/modules/catalog/store-queries";
import { cartLineSchema } from "@/modules/order/schema";
import { normalizeCart } from "@/modules/order/service";

// Cek ongkir untuk checkout (publik). Berat dihitung dari DB, bukan dari browser. Rate limit per IP.

const bodySchema = z.object({ destination: z.string().trim().min(3).max(120), items: z.array(cartLineSchema).min(1).max(20) });

export async function POST(request: Request) {
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Isi kecamatan dan kota tujuan." }, { status: 400 });
  const ip = await getClientIp();
  if (!(await hitRateLimit("ongkir", ip, 30, 3600))) return NextResponse.json({ options: [], fallback: true, error: "Terlalu banyak cek ongkir. Tanya lewat WA saja." }, { status: 429 });
  const items = normalizeCart(parsed.data.items);
  const products = await getCartProducts(items.map((i) => i.productId));
  const weight = items.reduce((sum, i) => sum + i.qty * (products.find((p) => p.id === i.productId)?.weightGram ?? 0), 0);
  const quote = await getOngkirQuote(parsed.data.destination, weight);
  if (!quote) return NextResponse.json({ options: [], fallback: true });
  return NextResponse.json({ options: quote.options, weightKg: quote.weightKg, fallback: false });
}
