"use client";

import { useSyncExternalStore } from "react";
import { MAX_QTY_PER_LINE, normalizeCart, type CartLine } from "@/modules/order/service";

// Keranjang di localStorage (SPEC 4.1). Isinya hanya ID produk + jumlah; harga selalu diambil ulang dari server.

const KEY = "gbk.cart.v1";
const EMPTY: CartLine[] = [];
const listeners = new Set<() => void>();
let cachedRaw: string | null = null;
let cachedLines: CartLine[] = EMPTY;

function read(): CartLine[] {
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(KEY);
  } catch {
    return EMPTY;
  }
  if (raw === cachedRaw) return cachedLines;
  cachedRaw = raw;
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    cachedLines = Array.isArray(parsed) ? normalizeCart(parsed) : EMPTY;
  } catch {
    cachedLines = EMPTY;
  }
  return cachedLines;
}

function write(lines: CartLine[]) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(normalizeCart(lines)));
  } catch {
    // Mode privat/penyimpanan penuh: keranjang tidak tersimpan, tapi halaman tetap jalan.
  }
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key === KEY) listener();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

export const cart = {
  add(productId: string, qty = 1) {
    const lines = read();
    const existing = lines.find((l) => l.productId === productId);
    write(
      existing
        ? lines.map((l) => (l.productId === productId ? { ...l, qty: Math.min(MAX_QTY_PER_LINE, l.qty + qty) } : l))
        : [...lines, { productId, qty }],
    );
  },
  setQty(productId: string, qty: number) {
    write(qty < 1 ? read().filter((l) => l.productId !== productId) : read().map((l) => (l.productId === productId ? { ...l, qty } : l)));
  },
  remove(productId: string) {
    write(read().filter((l) => l.productId !== productId));
  },
  clear() {
    write([]);
  },
};

export function useCartLines(): CartLine[] {
  return useSyncExternalStore(subscribe, read, () => EMPTY);
}

export function useCartCount(): number {
  return useCartLines().reduce((sum, l) => sum + l.qty, 0);
}
