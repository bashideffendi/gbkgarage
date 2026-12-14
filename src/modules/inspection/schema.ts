import { z } from "zod";
import { INSPECTION_STATUSES } from "./service";

const id = z.string().min(1).max(64);

export const inspectionItemSchema = z.object({
  itemId: id,
  status: z.enum(INSPECTION_STATUSES).optional(),
  note: z.string().trim().max(500).optional(),
  measurement: z.string().trim().max(40).optional(),
});
export const photoSchema = z.object({ itemId: id, mediaId: z.string().min(1).max(64) });
export const completeInspectionSchema = z.object({ workOrderId: id });

const money = z.number().int().min(0).max(1_000_000_000);

export const proposeItemSchema = z.object({
  workOrderId: id,
  kind: z.enum(["LABOR", "PART"]),
  description: z.string().trim().min(2, "Tulis nama pekerjaan atau part.").max(200),
  qty: z.number().int().min(1).max(999).default(1),
  priority: z.enum(["URGENT", "RECOMMENDED"]).default("RECOMMENDED"),
  inspectionItemId: id.optional(),
  serviceItemId: id.optional(),
  productId: id.optional(),
  /** Diabaikan untuk MEKANIK (usulan tanpa harga). */
  unitPrice: money.nullable().optional(),
});
export type ProposeItemInput = z.input<typeof proposeItemSchema>;

export const updateItemSchema = z.object({
  itemId: id,
  description: z.string().trim().min(2).max(200),
  qty: z.number().int().min(1).max(999),
  unitPrice: money,
  priority: z.enum(["URGENT", "RECOMMENDED"]),
});
export const itemIdSchema = z.object({ itemId: id });
export const sendEstimateSchema = z.object({ workOrderId: id });

export const verbalResponseSchema = z.object({
  estimateId: id,
  approvedIds: z.array(id).max(100),
  via: z.enum(["PHONE", "IN_PERSON"]),
  note: z.string().trim().max(500).default(""),
});

export const portalResponseSchema = z.object({
  token: z.string().min(10).max(100),
  estimateId: id,
  approvedIds: z.array(id).max(100),
  name: z.string().trim().min(2, "Tulis nama kamu.").max(80),
  website: z.string().max(200).default(""),
});
