"use client";

import { useSyncExternalStore } from "react";

/**
 * Carrito en el navegador (localStorage). No hay cuenta: el carrito es del dispositivo.
 * Guarda una foto de nombre, precio y stock para pintar al toque; antes de pagar se
 * refresca con el servidor (`refreshCart`) y el servidor vuelve a validar todo.
 */
export type CartItem = {
  productId: string;
  slug: string;
  name: string;
  priceArs: number;
  available: number;
  image: { url: string; alt: string } | null;
  qty: number;
};

export const MAX_QTY = 10;
const KEY = "mb-cart-v1";
const EMPTY: CartItem[] = [];

let items: CartItem[] = EMPTY;
let loaded = false;
const listeners = new Set<() => void>();

function load() {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  try {
    const raw = window.localStorage.getItem(KEY);
    const parsed = raw ? (JSON.parse(raw) as CartItem[]) : [];
    items = Array.isArray(parsed) ? parsed.filter((i) => i && typeof i.productId === "string" && i.qty > 0) : [];
  } catch {
    items = EMPTY;
  }
}

function commit(next: CartItem[]) {
  items = next;
  try {
    window.localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // Modo privado sin storage: el carrito vive solo en memoria.
  }
  for (const l of listeners) l();
}

function subscribe(listener: () => void) {
  load();
  listeners.add(listener);
  const onStorage = (e: StorageEvent) => {
    if (e.key !== KEY) return;
    loaded = false;
    load();
    listener();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

export function useCart() {
  return useSyncExternalStore(
    subscribe,
    () => {
      load();
      return items;
    },
    () => EMPTY,
  );
}

export const cart = {
  add(product: Omit<CartItem, "qty">, qty = 1) {
    load();
    const existing = items.find((i) => i.productId === product.productId);
    const limit = Math.min(MAX_QTY, product.available);
    if (existing) {
      commit(
        items.map((i) =>
          i.productId === product.productId ? { ...i, ...product, qty: Math.min(limit, i.qty + qty) } : i,
        ),
      );
    } else if (limit > 0) {
      commit([...items, { ...product, qty: Math.min(limit, qty) }]);
    }
  },
  setQty(productId: string, qty: number) {
    load();
    if (qty <= 0) return cart.remove(productId);
    commit(items.map((i) => (i.productId === productId ? { ...i, qty: Math.min(qty, MAX_QTY, i.available) } : i)));
  },
  remove(productId: string) {
    load();
    commit(items.filter((i) => i.productId !== productId));
  },
  /** Aplica datos frescos del servidor. Ajusta cantidades al stock y saca lo que ya no está. */
  sync(fresh: { id: string; slug: string; name: string; priceArs: number; available: number; image: CartItem["image"] }[]) {
    load();
    const byId = new Map(fresh.map((f) => [f.id, f]));
    const next: CartItem[] = [];
    for (const i of items) {
      const f = byId.get(i.productId);
      if (!f || f.available <= 0) continue;
      next.push({ ...i, slug: f.slug, name: f.name, priceArs: f.priceArs, available: f.available, image: f.image, qty: Math.min(i.qty, f.available, MAX_QTY) });
    }
    commit(next);
  },
  ids() {
    load();
    return items.map((i) => i.productId);
  },
  snapshot() {
    load();
    return items;
  },
  clear() {
    commit([]);
  },
};

export function cartTotals(list: CartItem[]) {
  return list.reduce(
    (acc, i) => ({ count: acc.count + i.qty, totalArs: acc.totalArs + i.qty * i.priceArs }),
    { count: 0, totalArs: 0 },
  );
}
