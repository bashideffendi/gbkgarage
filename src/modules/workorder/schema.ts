import { z } from "zod";
import { bookingContactFields } from "@/modules/booking/schema";
import { WO_STATUSES } from "./service";

const id = z.string().min(1).max(64);
const odometer = z
  .string()
  .trim()
  .regex(/^\d{1,7}$/, "Isi odometer dalam km, angka saja.")
  .transform(Number);
const complaint = z.string().trim().min(3, "Tulis keluhan atau pekerjaan yang diminta.").max(1000, "Maksimal 1000 huruf.");
const promisedAt = z
  .string()
  .trim()
  .refine((v) => v === "" || /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(v), "Format waktu tidak dikenal.")
  .default("");
const mechanicIds = z.array(id).max(5, "Maksimal 5 mekanik.").default([]);

export const checkInBookingSchema = z.object({ bookingId: id, odometer, complaint, promisedAt, mechanicIds });
export type CheckInBookingInput = z.input<typeof checkInBookingSchema>;

export const walkInSchema = z.object({ ...bookingContactFields, odometer, complaint, promisedAt, mechanicIds });
export type WalkInInput = z.input<typeof walkInSchema>;

export const assignSchema = z.object({ workOrderId: id, userIds: mechanicIds });
export const changeStatusSchema = z.object({ workOrderId: id, to: z.enum(WO_STATUSES), note: z.string().trim().max(500).default("") });
export const noteSchema = z.object({ workOrderId: id, note: z.string().trim().min(1, "Catatan masih kosong.").max(1000), isPublic: z.boolean().default(false) });
export const promisedSchema = z.object({ workOrderId: id, promisedAt });
export const pickPartSchema = z.object({ workOrderId: id, code: z.string().trim().min(1, "Scan atau ketik kode part.").max(64) });
