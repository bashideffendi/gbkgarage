import type { z } from "zod";
import { db } from "@/lib/db";
import type { SampleFlag } from "@/lib/labels";
import { assertCan, type AuthUser } from "@/lib/rbac";
import {
  SETTING_KEYS,
  businessProfileSchema,
  sampleFlagsSchema,
  scheduleSchema,
  type BusinessProfile,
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

type PublicSiteState = {
  isPrototype: boolean;
  business: BusinessProfile | null;
  schedule: Schedule | null;
};

const PUBLIC_FALLBACK: PublicSiteState = { isPrototype: true, business: null, schedule: null };

/**
 * Data untuk halaman publik (ISR). Saat build, DB tidak dibaca: build Railway tidak bisa menjangkau jaringan privat,
 * jadi halaman build memakai fallback lalu diperbarui di runtime setelah masa revalidate habis.
 * Kalau DB gagal dibaca, anggap masih mode prototipe (noindex + bar uji coba), jadi gagalnya ke arah aman.
 */
export async function getPublicSiteState(): Promise<PublicSiteState> {
  if (process.env.NEXT_PHASE === "phase-production-build") return PUBLIC_FALLBACK;
  try {
    const [flags, business, schedule] = await Promise.all([
      getSampleFlags(),
      getSetting(SETTING_KEYS.business, businessProfileSchema),
      getSetting(SETTING_KEYS.schedule, scheduleSchema),
    ]);
    return { isPrototype: flags.length > 0, business, schedule };
  } catch (error) {
    console.error("[settings] gagal membaca Setting publik", error);
    return PUBLIC_FALLBACK;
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
