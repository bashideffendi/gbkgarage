import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/session";

// Simpan / hapus langganan Web Push untuk user yang sedang masuk (SPEC 4.4).

const subscriptionSchema = z.object({
  endpoint: z.url().startsWith("https://").max(1000),
  keys: z.object({ p256dh: z.string().min(16).max(200), auth: z.string().min(8).max(100) }),
});
const unsubscribeSchema = z.object({ endpoint: z.string().max(1000) });

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Kamu perlu masuk dulu." }, { status: 401 });
  const parsed = subscriptionSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Data langganan tidak valid." }, { status: 400 });
  const { endpoint, keys } = parsed.data;
  const userAgent = request.headers.get("user-agent")?.slice(0, 200) ?? null;
  await db.pushSubscription.upsert({
    where: { endpoint },
    create: { endpoint, p256dh: keys.p256dh, auth: keys.auth, userId: user.id, userAgent },
    update: { p256dh: keys.p256dh, auth: keys.auth, userId: user.id, userAgent },
  });
  // Batasi jumlah perangkat per user supaya tabel tidak membengkak.
  const extra = await db.pushSubscription.findMany({ where: { userId: user.id }, orderBy: { updatedAt: "desc" }, skip: 10, select: { id: true } });
  if (extra.length > 0) await db.pushSubscription.deleteMany({ where: { id: { in: extra.map((e) => e.id) } } });
  return NextResponse.json({ ok: true });
}

export async function DELETE(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Kamu perlu masuk dulu." }, { status: 401 });
  const parsed = unsubscribeSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Data tidak valid." }, { status: 400 });
  await db.pushSubscription.deleteMany({ where: { endpoint: parsed.data.endpoint, userId: user.id } });
  return NextResponse.json({ ok: true });
}
