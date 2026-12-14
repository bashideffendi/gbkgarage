// Query baca untuk portal pelanggan (/k/, /r/) dan halaman publik /ulasan.
// Hanya field yang aman ditampilkan ke pemegang link; tanpa harga modal atau catatan internal.

import "server-only";
import { db } from "@/lib/db";
import { wibDateKey } from "@/lib/date";
import { isTokenExpired, isTokenShape } from "@/lib/token";
import { DEFAULT_LOYALTY } from "@/modules/loyalty/service";
import { getPublicSiteState } from "@/modules/settings/queries";
import { averageRating, nextServiceDue } from "./service";

export async function getCardByToken(token: string) {
  if (!isTokenShape(token)) return null;
  const c = await db.customer.findUnique({
    where: { cardToken: token },
    select: {
      id: true,
      name: true,
      vehicles: {
        orderBy: { createdAt: "asc" },
        select: {
          id: true,
          plate: true,
          generation: true,
          year: true,
          lastOdometer: true,
          lastServiceAt: true,
          workOrders: {
            where: { status: { not: "CANCELLED" } },
            orderBy: { createdAt: "desc" },
            take: 10,
            select: { id: true, code: true, createdAt: true, odometerIn: true, status: true, complaint: true, token: true, tokenExpiresAt: true },
          },
        },
      },
    },
  });
  if (!c || c.name === "Pelanggan dihapus") return null;
  const [balance, site] = await Promise.all([db.pointEntry.aggregate({ where: { customerId: c.id }, _sum: { delta: true } }), getPublicSiteState()]);
  const points = balance._sum.delta ?? 0;
  const now = new Date();
  return {
    id: c.id,
    name: c.name,
    points,
    pointValue: points * DEFAULT_LOYALTY.pointValue,
    vehicles: c.vehicles.map((v) => {
      const next = v.lastServiceAt
        ? nextServiceDue({
            lastServiceDate: wibDateKey(v.lastServiceAt),
            lastKm: v.lastOdometer ?? v.workOrders[0]?.odometerIn ?? null,
            history: v.workOrders.map((w) => ({ date: wibDateKey(w.createdAt), km: w.odometerIn })),
          })
        : null;
      return {
        id: v.id,
        plate: v.plate,
        generation: site.generations.find((g) => g.code === v.generation)?.label ?? null,
        year: v.year,
        lastOdometer: v.lastOdometer,
        lastServiceAt: v.lastServiceAt,
        next,
        history: v.workOrders.map((w) => ({
          id: w.id,
          code: w.code,
          createdAt: w.createdAt,
          odometerIn: w.odometerIn,
          status: w.status,
          complaint: w.complaint,
          // Link lacak servis hanya kalau tokennya masih berlaku.
          trackToken: w.token && !isTokenExpired(w.tokenExpiresAt, now) ? w.token : null,
        })),
      };
    }),
  };
}

export async function getReviewByToken(token: string) {
  if (!isTokenShape(token)) return null;
  const r = await db.review.findUnique({
    where: { token },
    select: { status: true, tokenExpiresAt: true, rating: true, customer: { select: { name: true } }, workOrder: { select: { code: true, vehicle: { select: { plate: true } } } } },
  });
  if (!r || isTokenExpired(r.tokenExpiresAt)) return null;
  return { submitted: r.status !== "AWAITING", rating: r.rating, firstName: r.customer.name.split(/\s+/)[0] ?? "", plate: r.workOrder?.vehicle.plate ?? null, code: r.workOrder?.code ?? null };
}

export type PublicReview = { id: string; rating: number; comment: string | null; name: string; generation: string | null; at: Date };

/** Ulasan tayang untuk website. Saat build tanpa DB, kembalikan kosong (halaman diperbarui lewat ISR). */
export async function listPublishedReviews(limit = 60): Promise<{ items: PublicReview[]; average: number | null; count: number }> {
  try {
    const [rows, agg, site] = await Promise.all([
      db.review.findMany({
        where: { status: "PUBLISHED", rating: { not: null } },
        orderBy: { submittedAt: "desc" },
        take: limit,
        select: { id: true, rating: true, comment: true, publishedName: true, submittedAt: true, createdAt: true, workOrder: { select: { vehicle: { select: { generation: true } } } } },
      }),
      db.review.aggregate({ where: { status: "PUBLISHED", rating: { not: null } }, _avg: { rating: true }, _count: true }),
      getPublicSiteState(),
    ]);
    const genLabel = (code: string | null | undefined) => (code ? (site.generations.find((g) => g.code === code)?.label ?? null) : null);
    const items = rows.map((r) => ({ id: r.id, rating: r.rating ?? 0, comment: r.comment, name: r.publishedName ?? "Pelanggan", generation: genLabel(r.workOrder?.vehicle.generation), at: r.submittedAt ?? r.createdAt }));
    const avg = agg._avg.rating;
    return { items, average: avg === null ? averageRating(items.map((i) => i.rating)) : Math.round(avg * 10) / 10, count: agg._count };
  } catch (error) {
    console.error("[crm] gagal membaca ulasan", error);
    return { items: [], average: null, count: 0 };
  }
}
