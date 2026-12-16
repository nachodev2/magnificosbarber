"use client";

import { motion } from "motion/react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { buttonClasses } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { transition } from "@/lib/motion";
import { agendaHref, type AgendaView } from "../links";

/** Día/Semana (segmentado con indicador que se desliza) + flechas y "Hoy". */
export function AgendaToolbar({
  view,
  ymd,
  title,
  prevYmd,
  nextYmd,
  showToday,
}: {
  view: AgendaView;
  ymd: string;
  title: string;
  prevYmd: string;
  nextYmd: string;
  showToday: boolean;
}) {
  const iconLink = cn(
    "grid size-11 place-items-center rounded-md border border-line-strong bg-surface-raised text-ink",
    "transition-[transform,background-color] duration-[var(--mb-duration-fast)] ease-out-strong hover:bg-surface-sunken",
    "active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
  );

  return (
    <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-center gap-2">
        <Link href={agendaHref(view, prevYmd)} className={iconLink} aria-label={view === "dia" ? "Día anterior" : "Semana anterior"}>
          <ChevronLeft aria-hidden="true" className="size-5" />
        </Link>
        <Link href={agendaHref(view, nextYmd)} className={iconLink} aria-label={view === "dia" ? "Día siguiente" : "Semana siguiente"}>
          <ChevronRight aria-hidden="true" className="size-5" />
        </Link>
        <h2 className="ml-2 text-title text-ink first-letter:uppercase" aria-live="polite">
          {title}
        </h2>
        {showToday ? (
          <Link href={agendaHref(view)} className={buttonClasses({ variant: "ghost", size: "sm", className: "ml-1" })}>
            Hoy
          </Link>
        ) : null}
      </div>

      <nav aria-label="Vista de la agenda" className="flex self-start rounded-md border border-line-strong bg-surface-raised p-1 sm:self-auto">
        {(["dia", "semana"] as const).map((v) => {
          const current = v === view;
          return (
            <Link
              key={v}
              href={agendaHref(v, ymd)}
              aria-current={current ? "page" : undefined}
              className={cn(
                "relative flex h-9 min-w-20 items-center justify-center rounded-sm px-3 text-label",
                "transition-colors duration-[var(--mb-duration-fast)] ease-out-strong",
                "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
                current ? "text-on-primary" : "text-ink-muted hover:text-ink",
              )}
            >
              {current ? (
                <motion.span layoutId="agenda-view" transition={transition.snappy} className="absolute inset-0 rounded-sm bg-primary" />
              ) : null}
              <span className="relative">{v === "dia" ? "Día" : "Semana"}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
