"use server";

import { randomInt } from "node:crypto";
import { hashPassword } from "better-auth/crypto";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { runAction, UserFacingError, type ActionResult } from "@/lib/action";
import { audit } from "@/lib/audit";
import { auth } from "@/lib/auth";
import { db, type Tx } from "@/lib/db";
import type { SampleFlag } from "@/lib/labels";
import { normalizePhone } from "@/lib/phone";
import { UnauthorizedError } from "@/lib/rbac";
import { getClientIp, getCurrentUser } from "@/lib/session";
import { validateTemplate } from "@/lib/wa";
import { confirmPhoto } from "@/modules/media/store";
import { WA_TEMPLATES, waTemplateOverridesSchema, type WaTemplateKey } from "@/modules/notify/templates";
import {
  SETTING_KEYS,
  bankFormSchema,
  bankSchema,
  businessFormSchema,
  changePasswordSchema,
  createUserSchema,
  generationFormSchema,
  sampleFlagFormSchema,
  sampleFlagsSchema,
  scheduleFormSchema,
  updateUserSchema,
  userIdSchema,
  waTemplateFormSchema,
} from "./schema";

// Pengaturan (D63). Setiap simpan menghapus penanda data contoh kelompoknya (SPEC 12.1) dan memperbarui halaman publik.

async function readJson(tx: Tx, key: string): Promise<unknown> {
  return (await tx.setting.findUnique({ where: { key }, select: { value: true } }))?.value ?? null;
}

async function writeJson(tx: Tx, key: string, value: unknown) {
  await tx.setting.upsert({ where: { key }, create: { key, value: value as object }, update: { value: value as object } });
}

async function dropFlag(tx: Tx, flag: SampleFlag) {
  const parsed = sampleFlagsSchema.safeParse(await readJson(tx, SETTING_KEYS.sampleFlags));
  const flags = parsed.success ? parsed.data : [];
  if (!flags.includes(flag)) return false;
  await writeJson(tx, SETTING_KEYS.sampleFlags, flags.filter((f) => f !== flag));
  return true;
}

function revalidateSite() {
  revalidatePath("/", "layout");
}

export async function saveBusiness(input: unknown) {
  const res = await runAction({
    input,
    schema: businessFormSchema,
    permission: "settings.business",
    run: async ({ tx, data }) => {
      const waNumber = data.waNumber === "" ? null : normalizePhone(data.waNumber);
      if (data.waNumber !== "" && !waNumber) throw new UserFacingError("Nomor WhatsApp tidak valid. Contoh: 0812 3456 7890.");
      const before = await readJson(tx, SETTING_KEYS.business);
      const value = { ...data, waNumber };
      await writeJson(tx, SETTING_KEYS.business, value);
      if (waNumber) await dropFlag(tx, "waNumber");
      return { result: null, audit: { action: "settings.business", entity: "setting", entityId: SETTING_KEYS.business, diff: { before, after: value } as object } };
    },
  });
  if (res.ok) revalidateSite();
  return res;
}

export async function saveSchedule(input: unknown) {
  const res = await runAction({
    input,
    schema: scheduleFormSchema,
    permission: "settings.business",
    run: async ({ tx, data }) => {
      const before = await readJson(tx, SETTING_KEYS.schedule);
      await writeJson(tx, SETTING_KEYS.schedule, data);
      await dropFlag(tx, "schedule");
      return { result: null, audit: { action: "settings.schedule", entity: "setting", entityId: SETTING_KEYS.schedule, diff: { before, after: data } as object } };
    },
  });
  if (res.ok) revalidateSite();
  return res;
}

export async function saveBank(input: unknown) {
  const res = await runAction({
    input,
    schema: bankFormSchema,
    permission: "settings.sensitive",
    run: async ({ tx, data }) => {
      const prev = bankSchema.safeParse(await readJson(tx, SETTING_KEYS.bank));
      const before = prev.success ? prev.data : null;
      let qrisMediaKey = before?.qrisMediaKey ?? null;
      if (data.qris === "remove") qrisMediaKey = null;
      else if (data.qris !== "keep") {
        const media = await confirmPhoto(tx, { mediaId: data.qris, ownerType: "setting", ownerId: SETTING_KEYS.bank });
        qrisMediaKey = media.key;
      }
      const accounts = data.accounts.map((a) => ({ ...a, number: a.number.replace(/[\s-]/g, "") }));
      if (accounts.length === 0 && !qrisMediaKey) throw new UserFacingError("Isi minimal satu rekening atau QRIS.");
      const value = { accounts, qrisMediaKey };
      await writeJson(tx, SETTING_KEYS.bank, value);
      await dropFlag(tx, "bank");
      return { result: null, audit: { action: "settings.bank", entity: "setting", entityId: SETTING_KEYS.bank, diff: { before, after: value } as object } };
    },
  });
  if (res.ok) revalidateSite();
  return res;
}

export async function saveGenerations(input: unknown) {
  const res = await runAction({
    input,
    schema: generationFormSchema,
    permission: "settings.business",
    run: async ({ tx, data }) => {
      const codes = data.items.map((i) => i.code.toUpperCase());
      if (new Set(codes).size !== codes.length) throw new UserFacingError("Kode generasi tidak boleh sama.");
      if (data.items.some((i) => i.toYear !== null && i.toYear < i.fromYear)) throw new UserFacingError("Tahun akhir harus setelah tahun awal.");
      // Kode yang dipakai kendaraan tidak boleh hilang (data lama tetap terbaca).
      const used = await tx.vehicle.findMany({ where: { generation: { notIn: codes } }, select: { generation: true }, distinct: ["generation"] });
      const orphan = used.map((u) => u.generation).filter(Boolean);
      if (orphan.length > 0) throw new UserFacingError(`Generasi ${orphan.join(", ")} masih dipakai kendaraan, jadi tidak bisa dihapus.`);
      const before = await readJson(tx, SETTING_KEYS.generations);
      const value = data.items.map((i) => ({ ...i, code: i.code.toUpperCase() }));
      await writeJson(tx, SETTING_KEYS.generations, value);
      return { result: null, audit: { action: "settings.generations", entity: "setting", entityId: SETTING_KEYS.generations, diff: { before, after: value } as object } };
    },
  });
  if (res.ok) revalidateSite();
  return res;
}

export async function saveWaTemplate(input: unknown) {
  return runAction({
    input,
    schema: waTemplateFormSchema,
    permission: "settings.business",
    run: async ({ tx, data }) => {
      if (!(data.key in WA_TEMPLATES)) throw new UserFacingError("Template tidak dikenal.");
      const key = data.key as WaTemplateKey;
      if (data.text !== null) {
        const check = validateTemplate(data.text, WA_TEMPLATES[key].vars);
        if (!check.ok) throw new UserFacingError(`Variabel tidak dikenal: ${check.unknown.map((v) => `{${v}}`).join(", ")}.`);
      }
      const parsed = waTemplateOverridesSchema.safeParse(await readJson(tx, SETTING_KEYS.waTemplates));
      const overrides: Record<string, string> = parsed.success ? { ...parsed.data } : {};
      const before = overrides[key] ?? null;
      if (data.text === null || data.text === WA_TEMPLATES[key].text) delete overrides[key];
      else overrides[key] = data.text;
      await writeJson(tx, SETTING_KEYS.waTemplates, overrides);
      return {
        result: null,
        audit: { action: data.text === null ? "settings.wa_template.reset" : "settings.wa_template", entity: "setting", entityId: `${SETTING_KEYS.waTemplates}:${key}`, diff: { before, after: data.text } },
      };
    },
  });
}

/** Kelompok yang tidak punya form (katalog lewat Katalog, logo/isi website ada di kode): pemilik menandai sudah final. */
export async function markSampleDone(input: unknown) {
  const res = await runAction({
    input,
    schema: sampleFlagFormSchema,
    permission: "settings.sensitive",
    run: async ({ tx, data }) => {
      const dropped = await dropFlag(tx, data.flag);
      return { result: dropped, audit: { action: "settings.sample_flag.clear", entity: "setting", entityId: SETTING_KEYS.sampleFlags, diff: { flag: data.flag } } };
    },
  });
  if (res.ok) revalidateSite();
  return res;
}

// ── Pengguna (OWNER) ──

const PASSWORD_ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789";

/** Kata sandi sementara yang mudah dibacakan: xxxx-xxxx-xxxx (≥ 10 karakter, wajib diganti saat masuk). */
function temporaryPassword(): string {
  const group = () => Array.from({ length: 4 }, () => PASSWORD_ALPHABET[randomInt(PASSWORD_ALPHABET.length)]).join("");
  return `${group()}-${group()}-${group()}`;
}

function newUserId(): string {
  return `usr_${Array.from({ length: 16 }, () => PASSWORD_ALPHABET[randomInt(PASSWORD_ALPHABET.length)]).join("")}`;
}

export async function createUser(input: unknown) {
  const res = await runAction({
    input,
    schema: createUserSchema,
    permission: "users.manage",
    run: async ({ tx, data }) => {
      if (await tx.user.findUnique({ where: { email: data.email }, select: { id: true } })) throw new UserFacingError("Email ini sudah dipakai akun lain.");
      const id = newUserId();
      const password = temporaryPassword();
      await tx.user.create({
        data: {
          id,
          name: data.name,
          email: data.email,
          emailVerified: true,
          role: data.role,
          active: true,
          mustChangePassword: true,
          accounts: { create: { id: `${id}_cred`, accountId: id, providerId: "credential", password: await hashPassword(password) } },
        },
      });
      return { result: { password, email: data.email }, audit: { action: "user.create", entity: "user", entityId: id, diff: { name: data.name, email: data.email, role: data.role } } };
    },
  });
  if (res.ok) revalidatePath("/admin/pengaturan");
  return res;
}

export async function updateUser(input: unknown) {
  const res = await runAction({
    input,
    schema: updateUserSchema,
    permission: "users.manage",
    run: async ({ tx, data, user }) => {
      if (data.id === user.id) throw new UserFacingError("Peran dan status akunmu sendiri tidak bisa diubah dari sini.");
      const target = await tx.user.findUnique({ where: { id: data.id }, select: { role: true, active: true } });
      if (!target) throw new UserFacingError("Akun tidak ditemukan.");
      const role = data.role ?? target.role;
      const active = data.active ?? target.active;
      if (target.role === "OWNER" && (role !== "OWNER" || !active)) {
        const owners = await tx.user.count({ where: { role: "OWNER", active: true, id: { not: data.id } } });
        if (owners === 0) throw new UserFacingError("Harus ada minimal satu Pemilik yang aktif.");
      }
      await tx.user.update({ where: { id: data.id }, data: { role, active } });
      // Nonaktif atau ganti peran: sesi lama diputus supaya izin baru langsung berlaku.
      if (!active || role !== target.role) await tx.session.deleteMany({ where: { userId: data.id } });
      return { result: null, audit: { action: "user.update", entity: "user", entityId: data.id, diff: { before: target, after: { role, active } } } };
    },
  });
  if (res.ok) revalidatePath("/admin/pengaturan");
  return res;
}

export async function resetUserPassword(input: unknown) {
  return runAction({
    input,
    schema: userIdSchema,
    permission: "users.manage",
    run: async ({ tx, data, user }) => {
      if (data.id === user.id) throw new UserFacingError("Untuk akunmu sendiri, pakai menu Ganti kata sandi.");
      const target = await tx.user.findUnique({ where: { id: data.id }, select: { email: true } });
      if (!target) throw new UserFacingError("Akun tidak ditemukan.");
      const password = temporaryPassword();
      const hash = await hashPassword(password);
      const updated = await tx.account.updateMany({ where: { userId: data.id, providerId: "credential" }, data: { password: hash } });
      if (updated.count === 0) await tx.account.create({ data: { id: `${data.id}_cred`, accountId: data.id, providerId: "credential", userId: data.id, password: hash } });
      await tx.user.update({ where: { id: data.id }, data: { mustChangePassword: true } });
      await tx.session.deleteMany({ where: { userId: data.id } });
      return { result: { password, email: target.email }, audit: { action: "user.password_reset", entity: "user", entityId: data.id } };
    },
  });
}

/** Ganti kata sandi sendiri (wajib saat login pertama, SPEC 10.1). Sesi lain diputus. */
export async function changeOwnPassword(input: unknown): Promise<ActionResult<null>> {
  const parsed = changePasswordSchema.safeParse(input);
  if (!parsed.success) {
    const fieldErrors: Record<string, string[]> = {};
    for (const issue of parsed.error.issues) {
      const key = String(issue.path[0] ?? "form");
      (fieldErrors[key] ??= []).push(issue.message);
    }
    return { ok: false, error: "Periksa lagi isian yang ditandai.", fieldErrors };
  }
  try {
    const user = await getCurrentUser();
    if (!user) throw new UnauthorizedError();
    try {
      await auth.api.changePassword({
        body: { currentPassword: parsed.data.current, newPassword: parsed.data.next, revokeOtherSessions: true },
        headers: await headers(),
      });
    } catch {
      return { ok: false, error: "Kata sandi lama salah.", fieldErrors: { current: ["Kata sandi lama salah."] } };
    }
    const ip = await getClientIp();
    await db.$transaction(async (tx) => {
      await tx.user.update({ where: { id: user.id }, data: { mustChangePassword: false } });
      await audit(tx, { actorId: user.id, ip, action: "user.password_change", entity: "user", entityId: user.id });
    });
    return { ok: true, data: null };
  } catch (error) {
    if (error instanceof UnauthorizedError) return { ok: false, error: "Sesi berakhir. Masuk lagi untuk melanjutkan." };
    console.error("[changeOwnPassword]", error);
    return { ok: false, error: "Terjadi kesalahan di server. Coba lagi." };
  }
}
