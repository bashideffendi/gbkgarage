import { siteConfig } from "@/config/site";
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
  business: {
    name: siteConfig.name,
    fullName: siteConfig.fullName,
    address: siteConfig.address,
    city: siteConfig.fullCity,
    mapsUrl: siteConfig.mapsUrl,
    waNumber: siteConfig.waNumber,
  },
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
export type AuditFilter = { entity?: string; actorId?: string; q?: string; before?: Date };

/** Audit log dengan filter & paginasi kursor (sebelum waktu tertentu). Hanya OWNER. */
export async function listAuditLogs(user: AuthUser, filter: AuditFilter = {}, limit = 50) {
  assertCan(user, "audit.read");
  const rows = await db.auditLog.findMany({
    where: {
      ...(filter.entity ? { entity: filter.entity } : {}),
      ...(filter.actorId ? { actorId: filter.actorId === "sistem" ? null : filter.actorId } : {}),
      ...(filter.q ? { OR: [{ action: { contains: filter.q, mode: "insensitive" as const } }, { entityId: { contains: filter.q } }] } : {}),
      ...(filter.before ? { at: { lt: filter.before } } : {}),
    },
    orderBy: { at: "desc" },
    take: Math.min(limit, 200) + 1,
    select: { id: true, at: true, action: true, entity: true, entityId: true, ip: true, diff: true, actor: { select: { name: true } } },
  });
  const more = rows.length > limit;
  return { items: rows.slice(0, limit), next: more ? rows[limit - 1]!.at : null };
}

export async function auditFacets(user: AuthUser) {
  assertCan(user, "audit.read");
  const [entities, actors] = await Promise.all([
    db.auditLog.groupBy({ by: ["entity"], _count: true, orderBy: { _count: { entity: "desc" } }, take: 20 }),
    db.user.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
  ]);
  return { entities: entities.map((e) => e.entity), actors };
}

/** Daftar akun tim untuk tab Pengguna (OWNER). */
export async function listUsers(user: AuthUser) {
  assertCan(user, "users.manage");
  return db.user.findMany({
    orderBy: [{ active: "desc" }, { role: "asc" }, { name: "asc" }],
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      active: true,
      mustChangePassword: true,
      createdAt: true,
      sessions: { orderBy: { updatedAt: "desc" }, take: 1, select: { updatedAt: true } },
      employee: { select: { name: true } },
    },
  });
}
