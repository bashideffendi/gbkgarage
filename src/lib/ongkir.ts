import type { Prisma } from "@/generated/prisma/client";
import { db } from "./db";

// Cek ongkir (SPEC 6.7, CLAUDE.md aturan 10): API key hanya di server, hasil di-cache 24 jam per (tujuan + kelompok berat 1 kg).
// Kalau penyedia belum diatur atau gagal → null, lalu checkout menawarkan "Tanya ongkir via WA".

export type OngkirOption = { courier: string; service: string; description: string; cost: number; etd: string | null };
export type OngkirQuote = { destination: string; weightKg: number; options: OngkirOption[]; cached: boolean };

const CACHE_HOURS = 24;
const TIMEOUT_MS = 6_000;

/** Kelompok berat: dibulatkan ke atas per 1 kg, minimal 1 kg. */
export function weightKg(weightGram: number): number {
  return Math.max(1, Math.ceil(weightGram / 1000));
}

/** Tujuan dinormalisasi supaya "Kartasura, Sukoharjo" dan "kartasura sukoharjo" berbagi cache. */
export function normalizeDestination(text: string): string {
  return text
    .toLowerCase()
    .replace(/\b(kab(upaten)?|kota|kec(amatan)?)\.?\b/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ")
    .slice(0, 80);
}

export function ongkirCacheKey(destination: string, weightGram: number): string {
  return `${normalizeDestination(destination)}:${weightKg(weightGram)}`;
}

function provider(): "mock" | "rajaongkir" | null {
  const p = process.env.ONGKIR_PROVIDER;
  if (p === "mock") return "mock";
  if (p === "rajaongkir" && process.env.ONGKIR_API_KEY && process.env.ONGKIR_ORIGIN_ID) return "rajaongkir";
  return null;
}

export function isOngkirEnabled(): boolean {
  return provider() !== null;
}

/** Tarif tiruan yang stabil untuk test (bukan harga sungguhan). */
export function mockRates(destination: string, kg: number): OngkirOption[] {
  const far = normalizeDestination(destination).length % 3;
  return [
    { courier: "jne", service: "REG", description: "Layanan reguler", cost: 9_000 + far * 4_000 + (kg - 1) * 8_000, etd: "2-3" },
    { courier: "jne", service: "YES", description: "Yakin esok sampai", cost: 18_000 + far * 6_000 + (kg - 1) * 15_000, etd: "1" },
    { courier: "pos", service: "Pos Reguler", description: "Pos reguler", cost: 8_000 + far * 3_500 + (kg - 1) * 7_000, etd: "3-5" },
  ];
}

async function fetchJson(url: string, init: RequestInit): Promise<unknown> {
  const res = await fetch(url, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!res.ok) throw new Error(`ongkir HTTP ${res.status}`);
  return res.json();
}

/** RajaOngkir (Komerce): cari id tujuan dari teks, lalu hitung tarif. */
async function rajaOngkirRates(destination: string, kg: number): Promise<OngkirOption[]> {
  const base = "https://rajaongkir.komerce.id/api/v1";
  const key = process.env.ONGKIR_API_KEY!;
  const search = (await fetchJson(`${base}/destination/domestic-destination?search=${encodeURIComponent(destination)}&limit=1&offset=0`, {
    headers: { key },
  })) as { data?: Array<{ id: number | string }> };
  const destId = search.data?.[0]?.id;
  if (destId === undefined) return [];
  const body = new URLSearchParams({
    origin: process.env.ONGKIR_ORIGIN_ID!,
    destination: String(destId),
    weight: String(kg * 1000),
    courier: process.env.ONGKIR_COURIERS || "jne:jnt:sicepat:pos",
    price: "lowest",
  });
  const cost = (await fetchJson(`${base}/calculate/domestic-cost`, {
    method: "POST",
    headers: { key, "content-type": "application/x-www-form-urlencoded" },
    body,
  })) as { data?: Array<{ code?: string; service?: string; description?: string; cost?: number; etd?: string }> };
  return (cost.data ?? [])
    .filter((o) => typeof o.cost === "number" && o.cost > 0 && o.code && o.service)
    .map((o) => ({ courier: o.code!.toLowerCase(), service: o.service!, description: o.description ?? "", cost: Math.round(o.cost!), etd: o.etd || null }))
    .sort((a, b) => a.cost - b.cost)
    .slice(0, 8);
}

/** Tarif ke tujuan untuk berat tertentu, dari cache bila ada. null = penyedia tidak aktif atau gagal. */
export async function getOngkirQuote(destination: string, weightGram: number, now = new Date()): Promise<OngkirQuote | null> {
  const p = provider();
  const normalized = normalizeDestination(destination);
  if (!p || normalized.length < 3) return null;
  const kg = weightKg(weightGram);
  const key = ongkirCacheKey(destination, weightGram);
  const hit = await db.ongkirCache.findUnique({ where: { key } });
  if (hit && hit.expiresAt > now) return { destination: normalized, weightKg: kg, options: hit.payload as OngkirOption[], cached: true };
  try {
    const options = p === "mock" ? mockRates(destination, kg) : await rajaOngkirRates(destination, kg);
    if (options.length === 0) return null;
    const expiresAt = new Date(now.getTime() + CACHE_HOURS * 3600_000);
    const payload = options as unknown as Prisma.InputJsonValue;
    await db.ongkirCache.upsert({ where: { key }, create: { key, payload, expiresAt }, update: { payload, expiresAt } });
    return { destination: normalized, weightKg: kg, options, cached: false };
  } catch (error) {
    console.error("[ongkir]", error instanceof Error ? error.message : error);
    return null;
  }
}

/** Cocokkan pilihan pelanggan dengan tarif dari server (harga tidak pernah dipercaya dari browser). */
export function pickOption(quote: OngkirQuote | null, courier: string, service: string): OngkirOption | null {
  return quote?.options.find((o) => o.courier === courier.toLowerCase() && o.service === service) ?? null;
}
