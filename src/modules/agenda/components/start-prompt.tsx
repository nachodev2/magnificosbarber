"use client";

import { AnimatePresence, motion } from "motion/react";
import { Button } from "@/components/ui/button";
import { formatTime } from "@/lib/format";
import { transition } from "@/lib/motion";
import type { AgendaItem } from "../queries";

/**
 * "¿Empezó el corte de Juan?" — aparece abajo, sobre la agenda, cuando se acerca un turno.
 * No es un modal: no bloquea la pantalla ni roba el foco; se anuncia con role="status".
 */
export function StartPrompt({
  item,
  pending,
  onConfirm,
  onSnooze,
}: {
  item: AgendaItem | null;
  pending: boolean;
  onConfirm: (item: AgendaItem) => void;
  onSnooze: (item: AgendaItem) => void;
}) {
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 flex justify-center px-4 pb-[max(1rem,env(safe-area-inset-bottom))] lg:pl-60">
      <AnimatePresence mode="wait">
        {item ? (
          <motion.section
            key={item.id}
            role="status"
            aria-label="Turno por empezar"
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0, transition: transition.sheet }}
            exit={{ opacity: 0, y: 12, transition: transition.exit }}
            className="pointer-events-auto flex w-full max-w-xl flex-col gap-4 rounded-lg border border-line bg-surface-raised p-4 shadow-raise sm:flex-row sm:items-center sm:justify-between sm:p-6"
          >
            <div className="flex flex-col gap-1">
              <span className="text-overline text-ink-muted">
                Turno de las <time dateTime={item.startsAt}>{formatTime(new Date(item.startsAt))}</time>
              </span>
              <p className="text-title text-ink">¿Empezó el corte de {item.customerName?.split(" ")[0] ?? "tu cliente"}?</p>
            </div>
            <div className="flex gap-2">
              <Button variant="secondary" onClick={() => onSnooze(item)} disabled={pending} className="flex-1 sm:flex-none">
                Todavía no
              </Button>
              <Button onClick={() => onConfirm(item)} loading={pending} className="flex-1 sm:flex-none">
                Sí, empezar
              </Button>
            </div>
          </motion.section>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
