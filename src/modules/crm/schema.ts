import { z } from "zod";
import { isValidPhone } from "@/lib/phone";
import { SEGMENTS } from "./service";

const id = z.string().min(1).max(64);

export const customerSchema = z.object({
  id,
  name: z.string().trim().min(2, "Isi nama pelanggan.").max(80),
  phone: z.string().trim().refine(isValidPhone, "Nomor HP belum benar."),
  email: z.union([z.literal(""), z.email("Email belum benar.").max(120)]).default(""),
  address: z.string().trim().max(300).default(""),
  notes: z.string().trim().max(1000).default(""),
  tags: z.array(z.string().max(40)).max(20).default([]),
  waOptOut: z.boolean().default(false),
});

export const customerIdSchema = z.object({ customerId: id });

export const reminderUpdateSchema = z.object({ id, status: z.enum(["SKIPPED", "BOOKED", "QUEUED"]), note: z.string().trim().max(200).default("") });

export const CAMPAIGN_TEMPLATES = ["campaign_general", "service_due", "customer_card"] as const;
export const campaignSchema = z.object({
  name: z.string().trim().min(3, "Beri nama kampanye.").max(80),
  segment: z.enum(SEGMENTS.map((s) => s.key) as [string, ...string[]]),
  templateKey: z.enum(CAMPAIGN_TEMPLATES),
});
export const recipientSchema = z.object({ campaignId: id, customerId: id, status: z.enum(["SKIPPED", "QUEUED"]) });

export const moderateSchema = z.object({ id, action: z.enum(["publish", "hide"]) });

export const reviewSubmitSchema = z.object({
  token: z.string().min(32).max(100),
  rating: z.coerce.number().int().min(1, "Pilih bintang 1 sampai 5.").max(5, "Pilih bintang 1 sampai 5."),
  comment: z.string().trim().max(1000, "Maksimal 1.000 karakter.").default(""),
  allowPublish: z.boolean().default(false),
  website: z.string().max(200).default(""),
  startedAt: z.number().int(),
});
