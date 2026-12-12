import type { z } from "zod";
import { db } from "@/lib/db";
import type { SampleFlag } from "@/lib/labels";
import { assertCan, type AuthUser } from "@/lib/rbac";
import { SETTING_KEYS, businessProfileSchema, sampleFlagsSchema, scheduleSchema } from "./schema";

/** Baca satu Setting dan validasi bentuknya. Bentuk salah atau belum ada → null. */
export async function getSetting<S extends z.ZodType>(key: string, schema: S): Promise<z.infer<S> | null> {
  const row = await db.setting.findUnique({ where: { key }, select: { value: true } });
  if (!row) return null;
  const parsed = schema.safeParse(row.value);
  return parsed.success ? parsed.data : null;
}

/** Kelompok data yang masih contoh (SPEC 12.1). */
export async function getSampleFlags(): Promise<SampleFlag[]> {
  return (await getSetting(SETTING_KEYS.sampleFlags, sampleFlagsSchema)) ?? [];
}

/**
 * Data untuk halaman publik (static/ISR). Kalau DB tidak terjangkau (mis. saat build atau DB sedang bangun),
 * anggap masih mode prototipe: noindex + bar uji coba tetap tampil, jadi gagalnya ke arah aman.
 */
export async function getPublicSiteState() {
  try {
    const [flags, business, schedule] = await Promise.all([
      getSampleFlags(),
      getSetting(SETTING_KEYS.business, businessProfileSchema),
      getSetting(SETTING_KEYS.schedule, scheduleSchema),
    ]);
    return { isPrototype: flags.length > 0, business, schedule };
  } catch (error) {
    console.error("[settings] gagal membaca Setting publik", error);
    return { isPrototype: true, business: null, schedule: null };
  }
}

/** Audit log, hanya OWNER. */
export async function listAuditLogs(user: AuthUser, limit = 100) {
  assertCan(user, "audit.read");
  return db.auditLog.findMany({
    orderBy: { at: "desc" },
    take: Math.min(limit, 500),
    select: {
      id: true,
      at: true,
      action: true,
      entity: true,
      entityId: true,
      ip: true,
      actor: { select: { name: true } },
    },
  });
}
