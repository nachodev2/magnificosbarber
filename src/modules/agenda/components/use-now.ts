"use client";

import { useSyncExternalStore } from "react";

/**
 * Hora actual que se actualiza sola, sin desajustes de hidratación:
 * en el servidor (y en el primer render) devuelve null.
 */
function subscribe(interval: number) {
  return (onChange: () => void) => {
    const id = window.setInterval(onChange, interval);
    const onVisible = () => document.visibilityState === "visible" && onChange();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", onVisible);
    };
  };
}

const subscribers = new Map<number, ReturnType<typeof subscribe>>();

export function useNow(interval = 1000): number | null {
  let sub = subscribers.get(interval);
  if (!sub) {
    sub = subscribe(interval);
    subscribers.set(interval, sub);
  }
  return useSyncExternalStore(
    sub,
    () => Math.floor(Date.now() / interval) * interval,
    () => null,
  );
}

/** 754 s → "12:34" · 3754 s → "1:02:34" */
export function formatElapsed(ms: number) {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const mm = h ? String(m).padStart(2, "0") : String(m);
  return `${h ? `${h}:` : ""}${mm}:${String(s).padStart(2, "0")}`;
}
