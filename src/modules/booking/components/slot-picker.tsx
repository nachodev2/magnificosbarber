"use client";

import { AnimatePresence, motion, type Variants } from "motion/react";
import { useEffect, useRef } from "react";
import { Skeleton } from "@/components/ui";
import { cn } from "@/lib/cn";
import { formatTime } from "@/lib/format";
import { ease, stagger, transition } from "@/lib/motion";
import type { DayDTO } from "../actions";
import { capitalize, dayParts, longDay } from "../display";

/** Turnos por diente. Con más de cuatro en una hora (turnos cada 5 o 10 min) sigue en otro diente. */
const PER_TOOTH = 4;

type Slot = DayDTO["slots"][number];

function toTeeth(slots: Slot[]) {
  const teeth: { key: string; slots: Slot[] }[] = [];
  let hour = "";
  for (const s of slots) {
    const h = formatTime(new Date(s.startsAt)).slice(0, 2);
    const last = teeth.at(-1);
    if (last && h === hour && last.slots.length < PER_TOOTH) last.slots.push(s);
    else teeth.push({ key: s.startsAt, slots: [s] });
    hour = h;
  }
  return teeth;
}

/** Cada diente sale del lomo del peine. Se recorta en vez de estirarse, así los números no se deforman. */
const tooth: Variants = {
  hidden: { opacity: 0, x: -40 },
  show: { opacity: 1, x: 0, transition: { duration: 0.32, ease: ease.out } },
};

/**
 * Día y horario. Los días van en una tira horizontal (en el celular se desliza con el pulgar).
 * Los horarios son un peine: cada diente es una hora con sus turnos libres, así de un vistazo
 * se ve a qué hora hay más lugar.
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
            <Skeleton key={i} className="h-20 w-14 shrink-0" />
          ))}
        </div>
        <div className="-ml-4 flex flex-col gap-1.5 border-l-16 border-surface-sunken sm:ml-0">
          {["w-full", "w-3/4", "w-full", "w-1/2", "w-full", "w-3/4"].map((w, i) => (
            <Skeleton key={i} className={cn("h-12 rounded-l-none rounded-r-full", w)} />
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
      <motion.div
        ref={stripRef}
        layoutScroll
        role="group"
        aria-label="Día"
        className="-mx-4 flex snap-x scroll-px-4 gap-1 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:-mx-6 sm:scroll-px-6 sm:px-6"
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
                "relative flex h-20 w-14 shrink-0 snap-start flex-col items-start justify-between pb-3 text-left",
                "transition-[transform,color] duration-[var(--mb-duration-fast)] ease-out-strong",
                "active:scale-[0.96] active:duration-[var(--mb-duration-press)]",
                "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus",
                "disabled:pointer-events-none disabled:opacity-35",
                selected ? "text-ink" : "text-ink-muted hover:text-ink",
              )}
            >
              {selected ? (
                <motion.span
                  layoutId="booking-day"
                  transition={transition.snappy}
                  aria-hidden="true"
                  className="absolute bottom-0 left-0 h-1.5 w-10 bg-primary"
                />
              ) : null}
              <span className="text-caption font-medium first-letter:uppercase">
                {parts.weekday} <span className="sr-only">{parts.month}</span>
              </span>
              <span className="text-display-m" data-numeric>
                {parts.day}
              </span>
            </button>
          );
        })}
      </motion.div>

      <AnimatePresence mode="popLayout" initial={false}>
        {current ? (
          /* Al cambiar de día el peine queda quieto y vuelven a salir los dientes. */
          <motion.div
            key={current.date}
            initial="hidden"
            animate="show"
            exit={{ opacity: 0, transition: { duration: 0 } }}
            className="flex w-full flex-col gap-6"
          >
            <h3 className="text-title text-ink">{capitalize(longDay(current.date))}</h3>
            {[
              { label: "Mañana", slots: morning },
              { label: "Tarde", slots: afternoon },
            ]
              .filter((g) => g.slots.length > 0)
              .map((group) => (
                <section key={group.label} className="flex flex-col gap-3" aria-label={group.label}>
                  <p className="text-label text-ink-muted">{group.label}</p>
                  <motion.div
                    variants={stagger(0.03)}
                    className="-ml-4 flex flex-col gap-1.5 overflow-x-clip border-l-16 border-primary py-2 sm:ml-0"
                  >
                    {toTeeth(group.slots).map((t) => (
                      <motion.div
                        key={t.key}
                        variants={tooth}
                        style={{ width: `${(t.slots.length / PER_TOOTH) * 100}%` }}
                        className="flex rounded-r-full bg-surface-raised"
                      >
                        {t.slots.map((s) => {
                          const selected = s.startsAt === slot;
                          return (
                            <button
                              key={s.startsAt}
                              type="button"
                              aria-pressed={selected}
                              onClick={() => onSlotChange(s.startsAt)}
                              className={cn(
                                "relative h-12 min-w-0 flex-1 rounded-full text-body font-bold tracking-[-0.02em]",
                                "transition-[transform,color] duration-[var(--mb-duration-fast)] ease-out-strong",
                                "active:scale-[0.95] active:duration-[var(--mb-duration-press)]",
                                "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus",
                                selected ? "text-on-primary" : "text-ink hover:text-ink-muted",
                              )}
                            >
                              {selected ? (
                                <motion.span
                                  layoutId="booking-slot"
                                  transition={transition.snappy}
                                  aria-hidden="true"
                                  style={{ borderRadius: 999 }}
                                  className="absolute inset-0 bg-primary"
                                />
                              ) : null}
                              <time className="relative z-10" dateTime={s.startsAt}>
                                {formatTime(new Date(s.startsAt))}
                              </time>
                            </button>
                          );
                        })}
                      </motion.div>
                    ))}
                  </motion.div>
                </section>
              ))}
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
