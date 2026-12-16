"use client";

import { motion } from "motion/react";
import { Gift } from "lucide-react";
import { cn } from "@/lib/cn";
import { transition } from "@/lib/motion";

/** Los sellos del programa + el casillero del beneficio. Cada sello entra con un spring corto y escalonado. */
export function StampRow({ stamps, total }: { stamps: number; total: number }) {
  const filled = Math.min(stamps, total);
  return (
    <div role="img" aria-label={`${filled} de ${total} sellos${filled >= total ? ": tiene el beneficio" : ""}`} className="flex flex-wrap items-center gap-2">
      {Array.from({ length: total }, (_, i) => {
        const on = i < filled;
        return (
          <span key={i} className="relative grid size-10 place-items-center rounded-full border border-line-strong">
            {on ? (
              <motion.span
                initial={{ scale: 0.4, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ ...transition.snappy, delay: i * 0.04 }}
                className="absolute inset-0 rounded-full bg-primary"
              />
            ) : null}
            <span className={cn("relative font-display text-label", on ? "text-on-primary" : "text-ink-muted")} data-numeric>
              {i + 1}
            </span>
          </span>
        );
      })}
      <span
        className={cn(
          "grid size-10 place-items-center rounded-full border border-dashed",
          filled >= total ? "border-primary bg-primary-soft text-primary" : "border-line-strong text-ink-muted",
        )}
      >
        <Gift aria-hidden="true" className="size-4" />
      </span>
    </div>
  );
}
