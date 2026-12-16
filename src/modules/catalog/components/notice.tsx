"use client";

import { AnimatePresence, motion } from "motion/react";
import { Check, CircleAlert } from "lucide-react";
import { useEffect } from "react";
import { cn } from "@/lib/cn";
import { transition } from "@/lib/motion";

let seq = 0;
/** Id para cada aviso: si el mismo texto se repite, igual se vuelve a animar. */
export function noticeId() {
  return ++seq;
}

/**
 * Aviso flotante de resultado ("Corte finalizado…"). Se anuncia con aria-live y se va solo.
 * Entra desde arriba (abajo queda libre para la pregunta del corte) con spring corto y sale más rápido de lo que entra.
 */
export function Notice({
  notice,
  onDismiss,
  timeout = 4000,
}: {
  notice: { text: string; ok: boolean; at: number } | null;
  onDismiss: () => void;
  timeout?: number;
}) {
  useEffect(() => {
    if (!notice) return;
    const id = window.setTimeout(onDismiss, notice.ok ? timeout : timeout * 1.5);
    return () => window.clearTimeout(id);
  }, [notice, onDismiss, timeout]);

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 top-0 z-50 flex justify-center px-4 pt-[max(0.75rem,env(safe-area-inset-top))]"
    >
      <AnimatePresence>
        {notice ? (
          <motion.p
            key={notice.at}
            role={notice.ok ? "status" : "alert"}
            initial={{ opacity: 0, y: -16, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1, transition: transition.sheet }}
            exit={{ opacity: 0, y: -8, transition: transition.exit }}
            className={cn(
              "pointer-events-auto flex max-w-md items-center gap-2 rounded-md px-4 py-3 text-label shadow-raise",
              notice.ok ? "bg-ink text-surface" : "bg-danger text-on-primary",
            )}
          >
            {notice.ok ? (
              <Check aria-hidden="true" className="size-4 shrink-0" />
            ) : (
              <CircleAlert aria-hidden="true" className="size-4 shrink-0" />
            )}
            {notice.text}
          </motion.p>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
