import { cache } from "react";
import type { z } from "zod";
import { db, isDbUnreachableAtBuild } from "@/lib/db";
import type { SampleFlag } from "@/lib/labels";
import { assertCan, type AuthUser } from "@/lib/rbac";
import {
  SETTING_KEYS,
  businessProfileSchema,
  generationsSchema,
  sampleFlagsSchema,
  scheduleSchema,
  type BusinessProfile,
  type Generation,
  type Schedule,
} from "./schema";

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

export type PublicSiteState = {
  isPrototype: boolean;
  sampleFlags: SampleFlag[];
  business: BusinessProfile | null;
  schedule: Schedule | null;
  generations: Generation[];
};

const PUBLIC_FALLBACK: PublicSiteState = {
  isPrototype: true,
  sampleFlags: [],
  business: null,
  schedule: null,
  generations: [],
};

/**
 * Data untuk halaman publik (ISR). Saat build di Railway, DB tidak terjangkau, jadi halaman build memakai fallback
 * lalu diperbarui di runtime setelah masa revalidate habis.
 * Kalau DB gagal dibaca, anggap masih mode prototipe (noindex + bar uji coba), jadi gagalnya ke arah aman.
 */
export const getPublicSiteState = cache(async (): Promise<PublicSiteState> => {
  if (isDbUnreachableAtBuild()) return PUBLIC_FALLBACK;
  try {
    const [sampleFlags, business, schedule, generations] = await Promise.all([
      getSampleFlags(),
      getSetting(SETTING_KEYS.business, businessProfileSchema),
      getSetting(SETTING_KEYS.schedule, scheduleSchema),
      getSetting(SETTING_KEYS.generations, generationsSchema),
    ]);
    return { isPrototype: sampleFlags.length > 0, sampleFlags, business, schedule, generations: generations ?? [] };
  } catch (error) {
    console.error("[settings] gagal membaca Setting publik", error);
    return PUBLIC_FALLBACK;
  }
});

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
