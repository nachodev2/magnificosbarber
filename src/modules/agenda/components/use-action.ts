"use client";

import { useState, useTransition } from "react";
import type { ActionState } from "@/modules/catalog/action-state";
import { noticeId } from "@/modules/catalog/components/notice";

/** Ejecuta una Server Action por id y guarda el último mensaje para mostrarlo (aria-live). */
export function useRowAction() {
  const [pending, startTransition] = useTransition();
  const [pendingKey, setPendingKey] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ text: string; ok: boolean; at: number } | null>(null);

  function run(key: string, action: () => Promise<ActionState>, onDone?: (result: ActionState) => void) {
    setPendingKey(key);
    startTransition(async () => {
      try {
        const result = await action();
        if (result.message) setNotice({ text: result.message, ok: result.ok, at: noticeId() });
        onDone?.(result);
      } catch {
        setNotice({ text: "No se pudo guardar. Revisá la conexión y probá de nuevo.", ok: false, at: noticeId() });
      } finally {
        setPendingKey(null);
      }
    });
  }

  return { run, pending, pendingKey, notice, clearNotice: () => setNotice(null) };
}
