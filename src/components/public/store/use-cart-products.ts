"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { loadCart } from "@/modules/order/actions";
import type { StoreProduct } from "@/modules/catalog/store-queries";
import type { CartLine } from "@/modules/order/service";
import { useCartLines } from "./cart-store";

export type CartRow = CartLine & { product: StoreProduct | null };

const noopSubscribe = () => () => {};

/** Isi keranjang + data produk terbaru dari server (harga dan stok bisa berubah). */
export function useCartProducts() {
  const lines = useCartLines();
  const hydrated = useSyncExternalStore(noopSubscribe, () => true, () => false);
  const key = lines.map((l) => l.productId).sort().join(",");
  const [state, setState] = useState<{ key: string | null; products: StoreProduct[]; error: string | null }>({
    key: null,
    products: [],
    error: null,
  });

  useEffect(() => {
    if (!hydrated || key === "") return;
    let cancelled = false;
    loadCart(key.split(",")).then((res) => {
      if (cancelled) return;
      setState(res.ok ? { key, products: res.data, error: null } : { key, products: [], error: res.error });
    });
    return () => {
      cancelled = true;
    };
  }, [hydrated, key]);

  const loading = !hydrated || (key !== "" && state.key !== key);
  const byId = new Map(state.products.map((p) => [p.id, p]));
  const rows: CartRow[] = lines.map((l) => ({ ...l, product: byId.get(l.productId) ?? null }));
  const valid = rows.filter((r): r is CartRow & { product: StoreProduct } => r.product !== null && r.product.stock !== "OUT");
  const subtotal = valid.reduce((sum, r) => sum + r.qty * r.product.price, 0);
  const itemCount = valid.reduce((sum, r) => sum + r.qty, 0);
  const blocked = rows.some((r) => r.product === null || r.product.stock === "OUT");

  return { lines, rows, valid, subtotal, itemCount, blocked, loading, error: key === "" ? null : state.error, empty: hydrated && lines.length === 0 };
}
