"use server";

import { z } from "zod";
import { runAction, type ActionResult } from "@/lib/action";
import type { Tx } from "@/lib/db";
import { db } from "@/lib/db";
import { formatPhone } from "@/lib/phone";
import { requirePermission } from "@/lib/session";
import { buildWaLink, isWaDryRun, renderTemplate, type TemplateVars } from "@/lib/wa";
import { absoluteUrl } from "@/config/site";
import { formatRupiah } from "@/lib/money";
import { formatPlate } from "@/lib/plate";
import { bookingWaVars } from "@/modules/booking/wa";
import { formatDateShort, formatDateTime, wibDateKey } from "@/lib/date";
import { closingTimeOn, openingHoursText } from "@/modules/booking/service";
import { getSetting } from "@/modules/settings/queries";
import { SETTING_KEYS, scheduleSchema } from "@/modules/settings/schema";
import { WA_TEMPLATE_KEYS, resolveTemplate, waTemplateOverridesSchema, type WaTemplateKey } from "./templates";

// Tim menekan tombol kirim sendiri (SPEC 0, prinsip 2). Aplikasi hanya menyiapkan teks + link wa.me, lalu mencatat WaLog.

const ENTITIES = ["booking", "workorder", "order", "reminder", "customer", "campaign"] as const;

const waTargetSchema = z.object({
  templateKey: z.enum(WA_TEMPLATE_KEYS as [WaTemplateKey, ...WaTemplateKey[]]),
  entity: z.enum(ENTITIES),
  entityId: z.string().min(1).max(130),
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

type WaContext = { customer: { name: string; phone: string; waOptOut: boolean }; vars: TemplateVars };

const firstName = (name: string) => name.split(" ")[0] ?? name;

/** Variabel CRM dari kendaraan terakhir pelanggan (kartu, kampanye). */
async function customerContext(customerId: string): Promise<WaContext | null> {
  const c = await db.customer.findUnique({
    where: { id: customerId },
    select: {
      name: true,
      phone: true,
      waOptOut: true,
      cardToken: true,
      vehicles: { orderBy: [{ lastServiceAt: { sort: "desc", nulls: "last" } }, { createdAt: "desc" }], select: { plate: true, lastServiceAt: true, lastOdometer: true } },
    },
  });
  if (!c) return null;
  const v = c.vehicles[0];
  return {
    customer: c,
    vars: {
      nama: firstName(c.name),
      plat: c.vehicles.map((x) => formatPlate(x.plate)).join(", "),
      link: absoluteUrl(`/k/${c.cardToken}`),
      link_booking: absoluteUrl("/booking"),
      tanggal_terakhir: v?.lastServiceAt ? formatDateShort(v.lastServiceAt) : "",
      odometer_terakhir: v?.lastOdometer ? v.lastOdometer.toLocaleString("id-ID") : "",
      perkiraan: "dalam waktu dekat",
    },
  };
}

async function reminderContext(id: string): Promise<WaContext | null> {
  const r = await db.serviceReminder.findUnique({
    where: { id },
    select: {
      kind: true,
      dueDate: true,
      customer: { select: { name: true, phone: true, waOptOut: true } },
      vehicle: { select: { plate: true, lastServiceAt: true, lastOdometer: true } },
      workOrderId: true,
    },
  });
  if (!r) return null;
  const wo = r.workOrderId
    ? await db.workOrder.findUnique({
        where: { id: r.workOrderId },
        select: {
          token: true,
          pickedUpAt: true,
          review: { select: { token: true, status: true, tokenExpiresAt: true } },
          estimates: { where: { respondedAt: { not: null } }, orderBy: { round: "desc" }, select: { respondedAt: true, items: { where: { decision: "DECLINED" }, select: { description: true } } } },
        },
      })
    : null;
  const declined = wo?.estimates.flatMap((e) => e.items.map((i) => i.description)) ?? [];
  const reviewOpen = wo?.review && wo.review.status === "AWAITING" && wo.review.tokenExpiresAt > new Date();
  return {
    customer: r.customer,
    vars: {
      nama: firstName(r.customer.name),
      plat: formatPlate(r.vehicle.plate),
      tanggal: wo?.pickedUpAt ? formatDateShort(wo.pickedUpAt) : wo?.estimates[0]?.respondedAt ? formatDateShort(wo.estimates[0].respondedAt) : "",
      link: reviewOpen ? absoluteUrl(`/r/${wo!.review!.token}`) : wo ? absoluteUrl(`/s/${wo.token}`) : "",
      link_booking: absoluteUrl("/booking"),
      tanggal_terakhir: r.vehicle.lastServiceAt ? formatDateShort(r.vehicle.lastServiceAt) : "",
      odometer_terakhir: r.vehicle.lastOdometer ? r.vehicle.lastOdometer.toLocaleString("id-ID") : "",
      perkiraan: formatDateShort(r.dueDate),
      daftar_pekerjaan: [...new Set(declined)].slice(0, 5).join(", "),
    },
  };
}

async function loadContext(entity: (typeof ENTITIES)[number], entityId: string): Promise<WaContext | null> {
  if (entity === "reminder") return reminderContext(entityId);
  if (entity === "customer") return customerContext(entityId);
  if (entity === "campaign") {
    const [, customerId] = entityId.split(":");
    return customerId ? customerContext(customerId) : null;
  }
  if (entity === "booking") {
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
    if (!booking) return null;
    return {
      customer: booking.customer,
      vars: bookingWaVars({
        customerName: booking.customer.name,
        plate: booking.vehicle.plate,
        slotStart: booking.slotStart,
        token: booking.token,
        cancelReason: booking.cancelReason,
      }),
    };
  }
  const schedule = await getSetting(SETTING_KEYS.schedule, scheduleSchema);
  const hours = schedule ? { close: closingTimeOn(schedule, wibDateKey(new Date())) ?? "–", open: openingHoursText(schedule) } : { close: "–", open: "–" };
  const invoiceSelect = {
    where: { status: { not: "VOID" as const } },
    orderBy: { createdAt: "desc" as const },
    take: 1,
    select: {
      code: true,
      total: true,
      payments: { orderBy: { createdAt: "desc" as const }, select: { amount: true, status: true, rejectReason: true } },
    },
  };
  const paymentVars = (inv: { code: string; payments: Array<{ amount: number; status: string; rejectReason: string | null }> } | undefined, label: string) => {
    const accepted = inv?.payments.find((p) => p.status === "ACCEPTED");
    const rejected = inv?.payments.find((p) => p.status === "REJECTED");
    return {
      nomor_nota: inv?.code ?? "",
      jumlah: accepted ? formatRupiah(accepted.amount) : "",
      nomor: label,
      alasan: rejected?.rejectReason ?? "",
    };
  };

  if (entity === "order") {
    const order = await db.order.findUnique({
      where: { id: entityId },
      select: {
        code: true,
        token: true,
        courier: true,
        courierService: true,
        trackingNumber: true,
        itemsTotal: true,
        shippingCost: true,
        expiresAt: true,
        customer: { select: { name: true, phone: true, waOptOut: true } },
        invoice: { select: invoiceSelect.select },
      },
    });
    if (!order) return null;
    const inv = order.invoice ?? undefined;
    return {
      customer: order.customer,
      vars: {
        nama: order.customer.name.split(" ")[0] ?? order.customer.name,
        nomor_pesanan: order.code,
        link: absoluteUrl(`/o/${order.token}`),
        kurir: [order.courier, order.courierService].filter(Boolean).join(" ").toUpperCase(),
        resi: order.trackingNumber ?? "",
        jam_buka: hours.open,
        total: order.shippingCost === null ? "" : formatRupiah(order.itemsTotal + order.shippingCost),
        batas_bayar: formatDateTime(order.expiresAt),
        ...paymentVars(inv, order.code),
      },
    };
  }

  const wo = await db.workOrder.findUnique({
    where: { id: entityId },
    select: {
      code: true,
      token: true,
      customer: { select: { name: true, phone: true, waOptOut: true } },
      vehicle: { select: { plate: true } },
      estimates: { where: { status: { in: ["SENT", "RESPONDED"] } }, orderBy: { round: "desc" }, take: 1, select: { items: { select: { qty: true, unitPrice: true } } } },
      invoices: invoiceSelect,
    },
  });
  if (!wo) return null;
  const items = wo.estimates[0]?.items ?? [];
  const inv = wo.invoices[0];
  return {
    customer: wo.customer,
    vars: {
      nama: wo.customer.name.split(" ")[0] ?? wo.customer.name,
      plat: formatPlate(wo.vehicle.plate),
      link: absoluteUrl(`/s/${wo.token}`),
      jumlah_item: String(items.length),
      // Setelah nota ada, "total" = total nota; sebelumnya total estimasi.
      total: formatRupiah(inv ? inv.total : items.reduce((sum, i) => sum + (i.unitPrice ?? 0) * i.qty, 0)),
      jam_tutup: hours.close,
      ...paymentVars(inv, inv?.code ?? wo.code),
    },
  };
}

export async function prepareWa(input: unknown): Promise<ActionResult<WaDraft>> {
  const parsed = waTargetSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Pesan tidak dikenal." };
  const { templateKey, entity, entityId } = parsed.data;
  try {
    await requirePermission("wa.send");
    const ctx = await loadContext(entity, entityId);
    if (!ctx) return { ok: false, error: "Data tidak ditemukan." };
    const [overrides, sentBefore] = await Promise.all([
      getSetting(SETTING_KEYS.waTemplates, waTemplateOverridesSchema),
      db.waLog.count({ where: { entity, entityId, templateKey } }),
    ]);
    const { text, missing } = renderTemplate(resolveTemplate(templateKey, overrides), ctx.vars);
    const dryRun = isWaDryRun();
    return {
      ok: true,
      data: {
        text,
        link: dryRun ? null : buildWaLink(ctx.customer.phone, text),
        dryRun,
        phone: formatPhone(ctx.customer.phone),
        customerName: ctx.customer.name,
        optOut: ctx.customer.waOptOut,
        missing,
        sentBefore,
      },
    };
  } catch (error) {
    console.error("[wa.prepare]", error);
    return { ok: false, error: "Pesan WA gagal disiapkan. Coba lagi." };
  }
}

/** Pelanggan pemilik entitas. Untuk pengingat & kampanye, statusnya sekaligus ditandai terkirim. */
async function ownerOf(tx: Tx, entity: (typeof ENTITIES)[number], entityId: string, userId: string): Promise<{ customerId: string } | null> {
  const now = new Date();
  switch (entity) {
    case "booking":
      return tx.booking.findUnique({ where: { id: entityId }, select: { customerId: true } });
    case "order":
      return tx.order.findUnique({ where: { id: entityId }, select: { customerId: true } });
    case "workorder":
      return tx.workOrder.findUnique({ where: { id: entityId }, select: { customerId: true } });
    case "customer":
      return tx.customer.findUnique({ where: { id: entityId }, select: { id: true } }).then((c) => (c ? { customerId: c.id } : null));
    case "reminder": {
      await tx.serviceReminder.updateMany({ where: { id: entityId, status: "QUEUED" }, data: { status: "SENT", sentAt: now, sentById: userId } });
      return tx.serviceReminder.findUnique({ where: { id: entityId }, select: { customerId: true } });
    }
    case "campaign": {
      const [campaignId = "", customerId = ""] = entityId.split(":");
      await tx.campaignRecipient.updateMany({ where: { campaignId, customerId, status: "QUEUED" }, data: { status: "SENT", sentAt: now } });
      return { customerId };
    }
  }
}

/** Catat bahwa tim mengirim (atau menyalin) pesan WA. */
export async function logWaSent(input: unknown) {
  return runAction({
    input,
    schema: waTargetSchema,
    permission: "wa.send",
    run: async ({ tx, data, user }) => {
      const owner = await ownerOf(tx, data.entity, data.entityId, user.id);
      const log = await tx.waLog.create({
        data: { templateKey: data.templateKey, customerId: owner?.customerId ?? null, entity: data.entity, entityId: data.entityId, sentById: user.id },
        select: { id: true },
      });
      return {
        result: { id: log.id },
        audit: { action: "wa.sent", entity: data.entity, entityId: data.entityId, diff: { templateKey: data.templateKey } },
      };
    },
  });
}
