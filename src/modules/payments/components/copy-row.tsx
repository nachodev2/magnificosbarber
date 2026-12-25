"use client";

import { Check, Copy } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState } from "react";
import { cn } from "@/lib/cn";
import { transition } from "@/lib/motion";

/** Dato para transferir (alias, CBU, monto). Toda la fila copia, así se acierta con el pulgar. */
export function CopyRow({ label, value, copy = value, strong = false }: { label: string; value: string; copy?: string; strong?: boolean }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(t);
  }, [copied]);

  return (
    <button
      type="button"
      onClick={() => navigator.clipboard.writeText(copy).then(() => setCopied(true), () => {})}
      aria-label={`Copiar ${label.toLowerCase()}: ${value}`}
      className={cn(
        "flex min-h-16 w-full items-center justify-between gap-4 px-4 py-3 text-left sm:px-6",
        "transition-[transform,background-color] duration-[var(--mb-duration-fast)] ease-out-strong hover:bg-surface-sunken active:scale-[0.99]",
        "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus",
      )}
    >
      <span className="flex min-w-0 flex-col gap-0.5">
        <span className="text-caption text-ink-muted">{label}</span>
        <span className={cn("break-all text-ink select-text", strong ? "text-display-m" : value.length > 20 ? "text-body font-semibold" : "text-title")} data-numeric>
          {value}
        </span>
      </span>
      <span className="relative flex h-6 w-20 shrink-0 items-center justify-end text-label text-ink" aria-live="polite">
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.span
            key={copied ? "ok" : "copy"}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={transition.exit}
            className="inline-flex items-center gap-1.5"
          >
            {copied ? <Check aria-hidden="true" className="size-4" /> : <Copy aria-hidden="true" className="size-4" />}
            {copied ? "Copiado" : "Copiar"}
          </motion.span>
        </AnimatePresence>
      </span>
    </button>
  );
}
