"use server";

import { db } from "@/lib/db";
import { normalizePhone } from "@/lib/phone";
import { formatPlate, normalizePlate } from "@/lib/plate";
import { can } from "@/lib/rbac";
import { getCurrentUser } from "@/lib/session";

// Pencarian command palette (SPEC 7.11): pelanggan, plat, nota, produk. Hanya baca, tanpa audit.
// Hasil disaring per peran di server; MEKANIK tidak mendapat data pelanggan maupun nota.

export type SearchHit = { group: "Pelanggan" | "Kendaraan" | "Nota" | "Produk"; label: string; hint: string; href: string };

export async function paletteSearch(raw: unknown): Promise<SearchHit[]> {
  const user = await getCurrentUser();
  if (!user) return [];
  const q = typeof raw === "string" ? raw.trim().slice(0, 60) : "";
  if (q.length < 2) return [];
  const plate = normalizePlate(q) ?? q.toUpperCase().replace(/[^A-Z0-9]/g, "");
  const digits = q.replace(/\D/g, "");
  const phone = digits.length >= 4 ? (normalizePhone(digits)?.slice(2) ?? digits.replace(/^0/, "")) : null;
  const hits: SearchHit[] = [];

  const tasks: Array<Promise<void>> = [];
  if (can(user.role, "customer.read")) {
    tasks.push(
      db.customer
        .findMany({
          where: { name: { not: "Pelanggan dihapus" }, OR: [{ name: { contains: q, mode: "insensitive" } }, ...(phone ? [{ phone: { contains: phone } }] : [])] },
          orderBy: { updatedAt: "desc" },
          take: 5,
          select: { id: true, name: true, phone: true, vehicles: { select: { plate: true }, take: 2 } },
        })
        .then((rows) => {
          for (const c of rows) hits.push({ group: "Pelanggan", label: c.name, hint: c.vehicles.map((v) => formatPlate(v.plate)).join(", ") || `…${c.phone.slice(-4)}`, href: `/admin/pelanggan/${c.id}` });
        }),
    );
    if (plate.length >= 2) {
      tasks.push(
        db.vehicle
          .findMany({ where: { plate: { contains: plate } }, take: 5, select: { plate: true, generation: true, customer: { select: { id: true, name: true } } } })
          .then((rows) => {
            for (const v of rows) hits.push({ group: "Kendaraan", label: formatPlate(v.plate), hint: v.customer.name, href: `/admin/pelanggan/${v.customer.id}` });
          }),
      );
    }
  }
  if (can(user.role, "invoice.read") && /\d/.test(q)) {
    tasks.push(
      db.invoice
        .findMany({ where: { code: { contains: q.toUpperCase() }, status: { not: "DRAFT" } }, orderBy: { createdAt: "desc" }, take: 5, select: { id: true, code: true, customer: { select: { name: true } } } })
        .then((rows) => {
          for (const i of rows) hits.push({ group: "Nota", label: i.code, hint: i.customer?.name ?? "Penjualan langsung", href: `/admin/nota/${i.id}` });
        }),
    );
  }
  if (can(user.role, "catalog.write")) {
    tasks.push(
      db.product
        .findMany({
          where: { active: true, OR: [{ name: { contains: q, mode: "insensitive" } }, { sku: { contains: q.toUpperCase() } }, { barcode: q }] },
          orderBy: { name: "asc" },
          take: 5,
          select: { name: true, sku: true },
        })
        .then((rows) => {
          for (const p of rows) hits.push({ group: "Produk", label: p.name, hint: p.sku, href: `/admin/katalog?tab=produk&q=${encodeURIComponent(p.sku)}` });
        }),
    );
  }
  await Promise.all(tasks);
  const order = ["Pelanggan", "Kendaraan", "Nota", "Produk"];
  return hits.sort((a, b) => order.indexOf(a.group) - order.indexOf(b.group));
}
