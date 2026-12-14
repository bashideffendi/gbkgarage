"use server";

import { z } from "zod";
import { runAction, type ActionResult } from "@/lib/action";
import { db } from "@/lib/db";
import { formatPhone } from "@/lib/phone";
import { requirePermission } from "@/lib/session";
import { buildWaLink, isWaDryRun, renderTemplate } from "@/lib/wa";
import { bookingWaVars } from "@/modules/booking/wa";
import { getSetting } from "@/modules/settings/queries";
import { SETTING_KEYS } from "@/modules/settings/schema";
import { WA_TEMPLATE_KEYS, resolveTemplate, waTemplateOverridesSchema, type WaTemplateKey } from "./templates";

// Tim menekan tombol kirim sendiri (SPEC 0, prinsip 2). Aplikasi hanya menyiapkan teks + link wa.me, lalu mencatat WaLog.

const ENTITIES = ["booking"] as const;

const waTargetSchema = z.object({
  templateKey: z.enum(WA_TEMPLATE_KEYS as [WaTemplateKey, ...WaTemplateKey[]]),
  entity: z.enum(ENTITIES),
  entityId: z.string().min(1).max(64),
});

export type WaDraft = {
  text: string;
  /** null kalau mode uji coba (WA_DRY_RUN) atau nomor tidak valid. */
  link: string | null;
  dryRun: boolean;
  phone: string;
  customerName: string;
  optOut: boolean;
  missing: string[];
  sentBefore: number;
};

export async function prepareWa(input: unknown): Promise<ActionResult<WaDraft>> {
  const parsed = waTargetSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Pesan tidak dikenal." };
  const { templateKey, entityId } = parsed.data;
  try {
    await requirePermission("wa.send");
    const booking = await db.booking.findUnique({
      where: { id: entityId },
      select: {
        token: true,
        slotStart: true,
        cancelReason: true,
        customer: { select: { name: true, phone: true, waOptOut: true } },
        vehicle: { select: { plate: true } },
      },
    });
    if (!booking) return { ok: false, error: "Data booking tidak ditemukan." };
    const [overrides, sentBefore] = await Promise.all([
      getSetting(SETTING_KEYS.waTemplates, waTemplateOverridesSchema),
      db.waLog.count({ where: { entity: "booking", entityId, templateKey } }),
    ]);
    const { text, missing } = renderTemplate(
      resolveTemplate(templateKey, overrides),
      bookingWaVars({
        customerName: booking.customer.name,
        plate: booking.vehicle.plate,
        slotStart: booking.slotStart,
        token: booking.token,
        cancelReason: booking.cancelReason,
      }),
    );
    const dryRun = isWaDryRun();
    return {
      ok: true,
      data: {
        text,
        link: dryRun ? null : buildWaLink(booking.customer.phone, text),
        dryRun,
        phone: formatPhone(booking.customer.phone),
        customerName: booking.customer.name,
        optOut: booking.customer.waOptOut,
        missing,
        sentBefore,
      },
    };
  } catch (error) {
    console.error("[wa.prepare]", error);
    return { ok: false, error: "Pesan WA gagal disiapkan. Coba lagi." };
  }
}

/** Catat bahwa tim mengirim (atau menyalin) pesan WA. */
export async function logWaSent(input: unknown) {
  return runAction({
    input,
    schema: waTargetSchema,
    permission: "wa.send",
    run: async ({ tx, data, user }) => {
      const booking = await tx.booking.findUnique({ where: { id: data.entityId }, select: { customerId: true } });
      const log = await tx.waLog.create({
        data: { templateKey: data.templateKey, customerId: booking?.customerId ?? null, entity: data.entity, entityId: data.entityId, sentById: user.id },
        select: { id: true },
      });
      return {
        result: { id: log.id },
        audit: { action: "wa.sent", entity: data.entity, entityId: data.entityId, diff: { templateKey: data.templateKey } },
      };
    },
  });
}
