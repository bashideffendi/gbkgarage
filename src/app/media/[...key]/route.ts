import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { can } from "@/lib/rbac";
import { getCurrentUser } from "@/lib/session";
import { presignDownload } from "@/lib/storage";
import { isTokenExpired, isTokenShape } from "@/lib/token";
import { PUBLIC_MEDIA_KINDS } from "@/modules/media/service";
import { isOrderLinkActive } from "@/modules/order/service";

// Tampilkan foto: redirect ke presigned GET (SPEC 10.3 langkah 4).
// Foto inspeksi hanya untuk tim yang masuk, atau pelanggan dengan token WO yang masih berlaku (?t=).

type Props = { params: Promise<{ key: string[] }> };

export async function GET(request: Request, { params }: Props) {
  const key = (await params).key.join("/");
  const media = await db.media.findUnique({ where: { key }, select: { kind: true, ownerType: true, ownerId: true, confirmedAt: true } });
  if (!media || !media.confirmedAt) return new NextResponse(null, { status: 404 });

  let allowed = (PUBLIC_MEDIA_KINDS as readonly string[]).includes(media.kind);
  if (!allowed) {
    const user = await getCurrentUser();
    // Bukti bayar hanya untuk peran yang memeriksa pembayaran.
    allowed = !!user && (media.kind !== "PROOF" || can(user.role, "payment.write"));
  }
  if (!allowed && media.ownerType === "workorder" && media.ownerId) {
    const token = new URL(request.url).searchParams.get("t") ?? "";
    if (isTokenShape(token)) {
      const wo = await db.workOrder.findUnique({ where: { id: media.ownerId }, select: { token: true, tokenExpiresAt: true } });
      allowed = !!wo && wo.token === token && !isTokenExpired(wo.tokenExpiresAt);
    }
  }
  if (!allowed && media.ownerType === "order" && media.ownerId) {
    const token = new URL(request.url).searchParams.get("t") ?? "";
    if (isTokenShape(token)) {
      const order = await db.order.findUnique({ where: { id: media.ownerId }, select: { token: true, closedAt: true } });
      allowed = !!order && order.token === token && isOrderLinkActive(order);
    }
  }
  if (!allowed) return new NextResponse(null, { status: 404 });

  const target = await presignDownload(key);
  const res = NextResponse.redirect(new URL(target, request.url), 302);
  res.headers.set("cache-control", "private, max-age=3000");
  return res;
}
