import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { can } from "@/lib/rbac";
import { getCurrentUser } from "@/lib/session";
import { ALLOWED_IMAGE_TYPES, buildMediaKey, isStorageConfigured, MAX_IMAGE_BYTES, presignUpload } from "@/lib/storage";
import { loadWoForUser } from "@/modules/workorder/store";
import { UserFacingError } from "@/lib/errors";

// Presigned PUT untuk foto (SPEC 10.3 langkah 2). Satu foto = varian FULL + THUMB dengan id dasar yang sama.

const fileSchema = z.object({ contentType: z.enum(ALLOWED_IMAGE_TYPES), bytes: z.number().int().positive().max(MAX_IMAGE_BYTES) });
const bodySchema = z.object({
  kind: z.literal("INSPECTION"),
  workOrderId: z.string().min(1).max(40),
  full: fileSchema,
  thumb: fileSchema,
  width: z.number().int().positive().max(4000).optional(),
  height: z.number().int().positive().max(4000).optional(),
});

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Kamu perlu masuk dulu." }, { status: 401 });
  if (!can(user.role, "media.upload")) return NextResponse.json({ error: "Tidak punya akses." }, { status: 403 });
  if (!isStorageConfigured()) return NextResponse.json({ error: "Penyimpanan foto belum diatur." }, { status: 503 });
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Foto harus WebP/JPEG dan maksimal 200 KB." }, { status: 400 });
  const data = parsed.data;
  try {
    await loadWoForUser(db, data.workOrderId, user);
  } catch (error) {
    if (error instanceof UserFacingError) return NextResponse.json({ error: error.message }, { status: 403 });
    throw error;
  }

  const baseId = randomUUID().replace(/-/g, "");
  const now = new Date();
  const fullKey = buildMediaKey({ kind: data.kind, variant: "FULL", id: baseId, contentType: data.full.contentType, now });
  const thumbKey = buildMediaKey({ kind: data.kind, variant: "THUMB", id: baseId, contentType: data.thumb.contentType, now });
  const common = { kind: data.kind, ownerType: "workorder", ownerId: data.workOrderId, createdById: user.id } as const;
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
