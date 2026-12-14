import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/session";
import { isTokenExpired, isTokenShape } from "@/lib/token";
import { getBoardVersion, getWoVersion } from "@/modules/workorder/queries";

// Versi data untuk polling hemat (SPEC 13): hanya string versi, data lengkap diambil ulang kalau berubah.

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ scope: string }> };

const json = (v: string | null, status = 200) => NextResponse.json({ v }, { status, headers: { "cache-control": "no-store" } });

export async function GET(request: Request, { params }: Props) {
  const { scope } = await params;
  const url = new URL(request.url);

  if (scope === "s") {
    const token = url.searchParams.get("t") ?? "";
    if (!isTokenShape(token)) return json(null, 404);
    const wo = await db.workOrder.findUnique({ where: { token }, select: { id: true, tokenExpiresAt: true } });
    if (!wo || isTokenExpired(wo.tokenExpiresAt)) return json(null, 404);
    return json(await getWoVersion(wo.id));
  }

  if (scope === "o") {
    const token = url.searchParams.get("t") ?? "";
    if (!isTokenShape(token)) return json(null, 404);
    const order = await db.order.findUnique({ where: { token }, select: { updatedAt: true, invoice: { select: { updatedAt: true } } } });
    if (!order) return json(null, 404);
    return json(`${order.updatedAt.getTime()}:${order.invoice?.updatedAt.getTime() ?? 0}`);
  }

  const user = await getCurrentUser();
  if (!user) return json(null, 401);
  if (scope === "board") return json(await getBoardVersion(user));
  if (scope === "wo") {
    const id = url.searchParams.get("id") ?? "";
    const wo = await db.workOrder.findFirst({
      where: { id, ...(user.role === "MEKANIK" ? { mechanics: { some: { userId: user.id } } } : {}) },
      select: { id: true },
    });
    if (!wo) return json(null, 404);
    return json(await getWoVersion(wo.id));
  }
  return json(null, 404);
}
