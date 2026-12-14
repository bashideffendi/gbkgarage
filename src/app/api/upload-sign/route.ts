import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { can } from "@/lib/rbac";
import { getClientIp, getCurrentUser } from "@/lib/session";
import { hitRateLimit } from "@/lib/rate-limit";
import { isTokenExpired, isTokenShape } from "@/lib/token";
import { ALLOWED_IMAGE_TYPES, buildMediaKey, isStorageConfigured, MAX_IMAGE_BYTES, presignUpload } from "@/lib/storage";
import { loadWoForUser } from "@/modules/workorder/store";
import { UserFacingError } from "@/lib/errors";
import { effectiveOrderStatus } from "@/modules/order/service";

// Presigned PUT untuk foto (SPEC 10.3 langkah 2). Satu foto = varian FULL + THUMB dengan id dasar yang sama.

const fileSchema = z.object({ contentType: z.enum(ALLOWED_IMAGE_TYPES), bytes: z.number().int().positive().max(MAX_IMAGE_BYTES) });
const size = { width: z.number().int().positive().max(4000).optional(), height: z.number().int().positive().max(4000).optional() };
const bodySchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("INSPECTION"), workOrderId: z.string().min(1).max(40), full: fileSchema, thumb: fileSchema, ...size }),
  /** Bukti bayar dari /s/ (publik, tanpa login): dibatasi token WO + rate limit per IP. */
  z.object({ kind: z.literal("PROOF"), portal: z.enum(["s", "o"]).default("s"), token: z.string().min(10).max(100), full: fileSchema, thumb: fileSchema, ...size }),
  /** Gambar QRIS di Pengaturan (OWNER). Disimpan sebagai CONTENT karena tampil di halaman bayar publik. */
  z.object({ kind: z.literal("SETTING"), setting: z.literal("payment.accounts"), full: fileSchema, thumb: fileSchema, ...size }),
  /** Foto produk dari Katalog (OWNER/ADMIN). Publik karena tampil di toko. */
  z.object({ kind: z.literal("PRODUCT"), productId: z.string().min(1).max(64), full: fileSchema, thumb: fileSchema, ...size }),
]);

export async function POST(request: Request) {
  if (!isStorageConfigured()) return NextResponse.json({ error: "Penyimpanan foto belum diatur." }, { status: 503 });
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Foto harus WebP/JPEG dan maksimal 200 KB." }, { status: 400 });
  const data = parsed.data;
  let ownerType: "workorder" | "order" | "setting" | "product" = "workorder";
  let ownerId: string;
  let createdById: string | null = null;
  if (data.kind === "PROOF") {
    if (!isTokenShape(data.token)) return NextResponse.json({ error: "Link tidak berlaku." }, { status: 404 });
    const ip = await getClientIp();
    if (!(await hitRateLimit("proof-upload", ip, 10, 3600))) return NextResponse.json({ error: "Terlalu banyak unggahan. Coba lagi nanti." }, { status: 429 });
    if (data.portal === "o") {
      const order = await db.order.findUnique({ where: { token: data.token }, select: { id: true, status: true, expiresAt: true, invoiceId: true } });
      if (!order) return NextResponse.json({ error: "Link tidak berlaku." }, { status: 404 });
      if (effectiveOrderStatus(order.status, order.expiresAt) !== "AWAITING_PAYMENT" || !order.invoiceId) {
        return NextResponse.json({ error: "Pesanan ini tidak sedang menunggu pembayaran." }, { status: 409 });
      }
      ownerType = "order";
      ownerId = order.id;
    } else {
      const wo = await db.workOrder.findUnique({ where: { token: data.token }, select: { id: true, tokenExpiresAt: true } });
      if (!wo || isTokenExpired(wo.tokenExpiresAt)) return NextResponse.json({ error: "Link tidak berlaku." }, { status: 404 });
      const open = await db.invoice.count({ where: { workOrderId: wo.id, status: { in: ["UNPAID", "PARTIAL"] } } });
      if (open === 0) return NextResponse.json({ error: "Tidak ada tagihan yang perlu dibayar." }, { status: 409 });
      ownerId = wo.id;
    }
  } else if (data.kind === "SETTING") {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Kamu perlu masuk dulu." }, { status: 401 });
    if (!can(user.role, "settings.sensitive")) return NextResponse.json({ error: "Tidak punya akses." }, { status: 403 });
    ownerType = "setting";
    ownerId = data.setting;
    createdById = user.id;
  } else if (data.kind === "PRODUCT") {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Kamu perlu masuk dulu." }, { status: 401 });
    if (!can(user.role, "catalog.write")) return NextResponse.json({ error: "Tidak punya akses." }, { status: 403 });
    const product = await db.product.findUnique({ where: { id: data.productId }, select: { id: true } });
    if (!product) return NextResponse.json({ error: "Produk tidak ditemukan." }, { status: 404 });
    ownerType = "product";
    ownerId = product.id;
    createdById = user.id;
  } else {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Kamu perlu masuk dulu." }, { status: 401 });
    if (!can(user.role, "media.upload")) return NextResponse.json({ error: "Tidak punya akses." }, { status: 403 });
    try {
      await loadWoForUser(db, data.workOrderId, user);
    } catch (error) {
      if (error instanceof UserFacingError) return NextResponse.json({ error: error.message }, { status: 403 });
      throw error;
    }
    ownerId = data.workOrderId;
    createdById = user.id;
  }

  const baseId = randomUUID().replace(/-/g, "");
  const now = new Date();
  const kind = data.kind === "SETTING" ? "CONTENT" : data.kind;
  const fullKey = buildMediaKey({ kind, variant: "FULL", id: baseId, contentType: data.full.contentType, now });
  const thumbKey = buildMediaKey({ kind, variant: "THUMB", id: baseId, contentType: data.thumb.contentType, now });
  const common = { kind, ownerType, ownerId, createdById } as const;
  await db.media.createMany({
    data: [
      { id: baseId, key: fullKey, variant: "FULL", contentType: data.full.contentType, bytes: data.full.bytes, width: data.width, height: data.height, ...common },
      { key: thumbKey, variant: "THUMB", contentType: data.thumb.contentType, bytes: data.thumb.bytes, ...common },
    ],
  });
  const [fullUrl, thumbUrl] = await Promise.all([
    presignUpload(fullKey, data.full.contentType, data.full.bytes),
    presignUpload(thumbKey, data.thumb.contentType, data.thumb.bytes),
  ]);
  return NextResponse.json({ mediaId: baseId, uploads: { full: fullUrl, thumb: thumbUrl } });
}
