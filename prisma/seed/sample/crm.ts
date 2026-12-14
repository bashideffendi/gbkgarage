// Ulasan & riwayat pengingat contoh (F6) supaya halaman /ulasan, moderasi, dan analitik CRM punya isi saat prototipe.
// Seeded, idempoten lewat createMany skipDuplicates + ID tetap. Semua ID berawalan "smp_".

import type { PrismaClient } from "@/generated/prisma/client";
import { wibDateKey, wibToUtc } from "@/lib/date";
import { generateToken } from "@/lib/token";
import { shortName } from "@/modules/crm/service";
import { pointsEarned } from "@/modules/loyalty/service";
import { mulberry32 } from "./people";

const DAY = 86_400_000;

const COMMENTS: Record<number, string[]> = {
  5: [
    "Mekaniknya paham betul Sirion. Keluhan getar di setir hilang, dijelaskan juga penyebabnya.",
    "Booking lewat web gampang, datang langsung dikerjakan. Foto hasil inspeksi jelas banget.",
    "Harga sesuai estimasi, tidak ada tambahan tanpa izin. Recommended buat pemilik Sirion.",
    "Ganti oli dan filter cepat, sambil nunggu bisa lihat progresnya dari HP.",
    "AC dingin lagi setelah diservis. Bengkelnya rapi dan adminnya ramah.",
    "Sudah langganan dari Sirion lama sampai yang sekarang. Selalu puas.",
    "",
  ],
  4: [
    "Hasil servis bagus, cuma antre agak lama karena ramai. Overall puas.",
    "Penjelasan mekanik detail. Semoga stok part lebih lengkap biar nggak nunggu.",
    "Mesin jadi halus lagi. Tempat tunggu bisa ditambah kipas.",
    "",
  ],
  3: ["Servisnya oke tapi selesai lebih lama dari perkiraan.", ""],
  2: ["Harus balik lagi karena bunyi di kaki-kaki belum hilang. Tapi ditangani tanpa biaya tambahan."],
};

export async function seedCrm(db: PrismaClient, now = new Date()) {
  const rand = mulberry32(61);
  const chance = (p: number) => rand() < p;
  const pick = <T,>(list: T[]): T => list[Math.floor(rand() * list.length)]!;

  const wos = await db.workOrder.findMany({
    where: { id: { startsWith: "smp_" }, status: "DONE", pickedUpAt: { not: null } },
    orderBy: { pickedUpAt: "asc" },
    select: { id: true, customerId: true, vehicleId: true, pickedUpAt: true, customer: { select: { name: true } } },
  });

  // ── Ulasan: ±35% WO selesai mengisi ulasan; yang 10 hari terakhir sebagian masih menunggu moderasi. ──
  const reviews = [];
  for (const [i, w] of wos.entries()) {
    const picked = w.pickedUpAt!;
    const age = now.getTime() - picked.getTime();
    if (age < 3 * DAY || !chance(0.35)) continue;
    const rating = pick([5, 5, 5, 5, 5, 4, 4, 4, 3, 2]);
    const comment = pick(COMMENTS[rating] ?? [""]);
    const allowPublish = rating >= 3 ? chance(0.85) : chance(0.4);
    const submittedAt = new Date(picked.getTime() + (3 + Math.floor(rand() * 4)) * DAY + Math.floor(rand() * 10) * 3_600_000);
    if (submittedAt > now) continue;
    const pending = age < 12 * DAY;
    const status = pending ? "PENDING" : allowPublish && rating >= 3 ? "PUBLISHED" : "HIDDEN";
    reviews.push({
      id: `smp_rv_${String(i + 1).padStart(4, "0")}`,
      token: generateToken(),
      tokenExpiresAt: new Date(picked.getTime() + 33 * DAY),
      workOrderId: w.id,
      customerId: w.customerId,
      rating,
      comment: comment || null,
      allowPublish,
      status: status as "PENDING" | "PUBLISHED" | "HIDDEN",
      publishedName: status === "PUBLISHED" ? shortName(w.customer.name) : null,
      submittedAt,
      moderatedAt: pending ? null : new Date(submittedAt.getTime() + DAY),
      createdAt: new Date(picked.getTime() + 3 * DAY),
    });
  }
  const rv = await db.review.createMany({ data: reviews, skipDuplicates: true });

  // ── Riwayat pengingat berkala: dikirim ±7 hari sebelum jatuh tempo; BOOKED kalau ada WO berikutnya. ──
  const byVehicle = new Map<string, typeof wos>();
  for (const w of wos) byVehicle.set(w.vehicleId, [...(byVehicle.get(w.vehicleId) ?? []), w]);
  const reminders = [];
  for (const list of byVehicle.values()) {
    for (const [i, w] of list.entries()) {
      const due = new Date(w.pickedUpAt!.getTime() + 182 * DAY);
      const sentAt = new Date(due.getTime() - 7 * DAY);
      if (sentAt > now || !chance(0.7)) continue;
      const next = list[i + 1];
      const booked = !!next && next.pickedUpAt! > sentAt;
      reminders.push({
        id: `smp_rm_${w.id.slice(-4)}`,
        vehicleId: w.vehicleId,
        customerId: w.customerId,
        kind: "PERIODIC" as const,
        dueDate: wibToUtc(wibDateKey(due), "00:00"),
        status: (booked ? "BOOKED" : "SENT") as "BOOKED" | "SENT",
        workOrderId: w.id,
        sentAt,
        createdAt: sentAt,
      });
    }
  }
  const rm = await db.serviceReminder.createMany({ data: reminders, skipDuplicates: true });

  // ── Poin: nota contoh yang lunas memberi poin seperti di kasir (SPEC 6.8). ──
  const paid = await db.invoice.findMany({
    where: { id: { startsWith: "smp_" }, status: "PAID", customerId: { not: null }, points: { none: {} } },
    select: { id: true, code: true, customerId: true, total: true, issuedAt: true },
  });
  const pt = await db.pointEntry.createMany({
    data: paid
      .map((i) => ({ id: `smp_pt_${i.id.slice(4)}`, customerId: i.customerId!, delta: pointsEarned(i.total), reason: "EARN" as const, invoiceId: i.id, note: `Nota ${i.code}`, at: i.issuedAt ?? now }))
      .filter((p) => p.delta > 0),
    skipDuplicates: true,
  });
  return { reviews: rv.count, reminders: rm.count, points: pt.count };
}
