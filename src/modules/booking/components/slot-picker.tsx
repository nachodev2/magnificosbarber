"use client";

import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef } from "react";
import { Skeleton } from "@/components/ui";
import { cn } from "@/lib/cn";
import { formatTime } from "@/lib/format";
import { fadeUp, stagger, transition } from "@/lib/motion";
import type { DayDTO } from "../actions";
import { capitalize, dayParts, longDay } from "../display";

/**
 * Día y horario. Los días van en una tira horizontal (en el celular se desliza con el pulgar);
 * los horarios, agrupados en mañana y tarde.
 */
export function SlotPicker({
  days,
  loading,
  date,
  onDateChange,
  slot,
  onSlotChange,
}: {
  days: DayDTO[] | null;
  loading: boolean;
  date: string | null;
  onDateChange: (date: string) => void;
  slot: string | null;
  onSlotChange: (slot: string) => void;
}) {
  const stripRef = useRef<HTMLDivElement>(null);

  // Al abrir, el día elegido queda a la vista en la tira.
  useEffect(() => {
    if (!date) return;
    stripRef.current
      ?.querySelector<HTMLElement>(`[data-date="${date}"]`)
      ?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [date, days]);

  if (loading || !days) {
    return (
      <div className="flex flex-col gap-6" aria-busy="true" aria-label="Buscando horarios">
        <div className="flex gap-2 overflow-hidden">
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="h-18 w-14 shrink-0" />
          ))}
        </div>
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
          {Array.from({ length: 8 }, (_, i) => (
            <Skeleton key={i} className="h-11" />
          ))}
        </div>
      </div>
    );
  }

  const withSlots = days.filter((d) => d.slots.length > 0);
  if (withSlots.length === 0) {
    return (
      <p className="rounded-lg border border-line bg-surface-raised p-4 text-body text-ink-muted sm:p-6">
        No quedan horarios libres en los próximos días. Escribinos y vemos cómo hacerte un lugar.
      </p>
    );
  }

  const current = days.find((d) => d.date === date);
  const morning = current?.slots.filter((s) => Number(formatTime(new Date(s.startsAt)).slice(0, 2)) < 13) ?? [];
  const afternoon = current?.slots.filter((s) => Number(formatTime(new Date(s.startsAt)).slice(0, 2)) >= 13) ?? [];

  return (
    <div className="flex flex-col gap-6">
      <div
        ref={stripRef}
        role="group"
        aria-label="Día"
        className="-mx-4 flex snap-x scroll-px-4 gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:-mx-6 sm:scroll-px-6 sm:px-6"
      >
        {days.map((d) => {
          const parts = dayParts(d.date);
          const selected = d.date === date;
          const empty = d.slots.length === 0;
          return (
            <button
              key={d.date}
              type="button"
              data-date={d.date}
              aria-pressed={selected}
              aria-label={`${longDay(d.date)}${empty ? ", sin horarios" : ""}`}
              disabled={empty}
              onClick={() => onDateChange(d.date)}
              className={cn(
                "relative flex h-18 w-14 shrink-0 snap-start flex-col items-center justify-center gap-0.5 rounded-md border",
                "transition-[transform,border-color,color] duration-[var(--mb-duration-fast)] ease-out-strong",
                "active:scale-[0.96] active:duration-[var(--mb-duration-press)]",
                "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
                "disabled:pointer-events-none disabled:border-dashed disabled:opacity-40",
                selected ? "border-primary text-on-primary" : "border-line-strong text-ink hover:border-ink-muted",
              )}
            >
              {selected ? (
                <motion.span layoutId="booking-day" transition={transition.snappy} className="absolute inset-0 rounded-[3px] bg-primary" />
              ) : null}
              <span className="relative text-overline">{parts.weekday}</span>
              <span className="relative font-display text-2xl leading-none font-bold" data-numeric>
                {parts.day}
              </span>
              <span className={cn("relative text-caption", selected ? "text-on-primary" : "text-ink-muted")}>{parts.month}</span>
            </button>
          );
        })}
      </div>

      <AnimatePresence mode="wait" initial={false}>
        {current ? (
          <motion.div key={current.date} variants={fadeUp} initial="hidden" animate="show" exit="exit" className="flex flex-col gap-6">
            <h3 className="text-title text-ink">{capitalize(longDay(current.date))}</h3>
            {[
              { label: "Mañana", slots: morning },
              { label: "Tarde", slots: afternoon },
            ]
              .filter((g) => g.slots.length > 0)
              .map((group) => (
                <section key={group.label} className="flex flex-col gap-3" aria-label={group.label}>
                  <p className="text-overline text-ink-muted">{group.label}</p>
                  <motion.div variants={stagger(0.02)} initial="hidden" animate="show" className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                    {group.slots.map((s) => {
                      const selected = s.startsAt === slot;
                      return (
                        <motion.button
                          key={s.startsAt}
                          variants={fadeUp}
                          type="button"
                          aria-pressed={selected}
                          onClick={() => onSlotChange(s.startsAt)}
                          className={cn(
                            "relative h-11 rounded-md border text-label",
                            "transition-[border-color,color] duration-[var(--mb-duration-fast)] ease-out-strong active:scale-[0.97]",
                            "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
                            selected ? "border-primary text-on-primary" : "border-line-strong text-ink hover:bg-primary-soft",
                          )}
                        >
                          {selected ? (
                            <motion.span layoutId="booking-slot" transition={transition.snappy} className="absolute inset-0 rounded-[3px] bg-primary" />
                          ) : null}
                          <time className="relative" dateTime={s.startsAt}>
                            {formatTime(new Date(s.startsAt))}
                          </time>
                        </motion.button>
                      );
                    })}
                  </motion.div>
                </section>
              ))}
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
