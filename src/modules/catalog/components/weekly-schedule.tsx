"use client";

import { AnimatePresence, motion } from "motion/react";
import { Copy, Plus, X } from "lucide-react";
import { useMemo, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/cn";
import { transition } from "@/lib/motion";
import { saveWeeklySchedule } from "../actions";
import { Notice, noticeId } from "./notice";

type Slot = { key: string; weekday: number; startTime: string; endTime: string };

/** Lunes primero, como se piensa la semana en la barbería. */
const DAYS = [
  { weekday: 1, label: "Lunes" },
  { weekday: 2, label: "Martes" },
  { weekday: 3, label: "Miércoles" },
  { weekday: 4, label: "Jueves" },
  { weekday: 5, label: "Viernes" },
  { weekday: 6, label: "Sábado" },
  { weekday: 0, label: "Domingo" },
];

let seq = 0;
const newKey = () => `s${++seq}`;

export function WeeklySchedule({
  barberId,
  initial,
}: {
  barberId: string;
  initial: Array<{ weekday: number; startTime: string; endTime: string }>;
}) {
  const [slots, setSlots] = useState<Slot[]>(() => initial.map((s) => ({ ...s, key: newKey() })));
  const [saved, setSaved] = useState(() => JSON.stringify(initial));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState<{ text: string; ok: boolean; at: number } | null>(null);
  const [pending, startTransition] = useTransition();

  const plain = useMemo(
    () =>
      slots
        .map(({ weekday, startTime, endTime }) => ({ weekday, startTime, endTime }))
        .sort((a, b) => a.weekday - b.weekday || a.startTime.localeCompare(b.startTime)),
    [slots],
  );
  const dirty = JSON.stringify(plain) !== saved;

  const update = (key: string, patch: Partial<Slot>) => {
    setSlots((all) => all.map((s) => (s.key === key ? { ...s, ...patch } : s)));
    setErrors((e) => {
      if (!(key in e)) return e;
      const next = { ...e };
      delete next[key];
      return next;
    });
  };

  const addSlot = (weekday: number) => {
    const day = slots.filter((s) => s.weekday === weekday).sort((a, b) => a.startTime.localeCompare(b.startTime));
    const last = day.at(-1);
    const startTime = last ? (last.endTime < "16:00" ? "16:00" : last.endTime) : "10:00";
    const endTime = last ? (startTime < "21:00" ? "21:00" : "23:59") : "13:00";
    setSlots((all) => [...all, { key: newKey(), weekday, startTime, endTime }]);
  };

  const copyPrevious = (weekday: number, index: number) => {
    const prev = DAYS[index - 1].weekday;
    setSlots((all) => [
      ...all.filter((s) => s.weekday !== weekday),
      ...all.filter((s) => s.weekday === prev).map((s) => ({ ...s, key: newKey(), weekday })),
    ]);
  };

  const save = () =>
    startTransition(async () => {
      const sorted = [...slots];
      const result = await saveWeeklySchedule({
        barberId,
        slots: sorted.map(({ weekday, startTime, endTime }) => ({ weekday, startTime, endTime })),
      });
      if (result.ok) {
        setSaved(JSON.stringify(plain));
        setErrors({});
      } else if (result.slotErrors) {
        setErrors(Object.fromEntries(Object.entries(result.slotErrors).map(([i, msg]) => [sorted[Number(i)].key, msg])));
      }
      if (result.message) setNotice({ text: result.message, ok: result.ok, at: noticeId() });
    });

  return (
    <section aria-labelledby="semana-title" className="flex flex-col gap-4">
      <div className="flex items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h2 id="semana-title" className="text-title text-ink">
            Semana habitual
          </h2>
          <p className="text-caption text-ink-muted">Podés cargar más de una franja por día (ej. 10 a 13 y 16 a 21).</p>
        </div>
      </div>

      <ul className="flex flex-col divide-y divide-line rounded-lg border border-line bg-surface-raised">
        {DAYS.map(({ weekday, label }, index) => {
          const day = slots.filter((s) => s.weekday === weekday);
          return (
            <li key={weekday} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start sm:gap-6 sm:px-6">
              <div className="flex items-center justify-between sm:w-32 sm:flex-col sm:items-start sm:pt-2.5">
                <span className="text-label text-ink">{label}</span>
                <span className={cn("text-caption", day.length ? "text-ink-muted" : "text-ink-muted/80")}>
                  {day.length ? "" : "Cerrado"}
                </span>
              </div>
              <div className="flex flex-1 flex-col gap-2">
                <AnimatePresence initial={false}>
                  {day.map((slot) => (
                    <motion.div
                      key={slot.key}
                      initial={{ opacity: 0, y: -4 }}
                      animate={{ opacity: 1, y: 0, transition: transition.enter }}
                      exit={{ opacity: 0, transition: transition.exit }}
                      className="flex flex-col gap-1"
                    >
                      <div className="flex items-center gap-2">
                        <div className="min-w-0 flex-1 sm:max-w-40">
                          <Input
                            type="time"
                            aria-label={`${label}, desde`}
                            value={slot.startTime}
                            step={300}
                            onChange={(e) => update(slot.key, { startTime: e.target.value })}
                            aria-invalid={errors[slot.key] ? true : undefined}
                          />
                        </div>
                        <span className="text-caption text-ink-muted">a</span>
                        <div className="min-w-0 flex-1 sm:max-w-40">
                          <Input
                            type="time"
                            aria-label={`${label}, hasta`}
                            value={slot.endTime}
                            step={300}
                            onChange={(e) => update(slot.key, { endTime: e.target.value })}
                            aria-invalid={errors[slot.key] ? true : undefined}
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() => setSlots((all) => all.filter((s) => s.key !== slot.key))}
                          className="grid size-11 shrink-0 place-items-center rounded-md text-ink-muted transition-[transform,background-color,color] duration-[var(--mb-duration-fast)] ease-out-strong hover:bg-surface-sunken hover:text-ink focus-visible:outline-2 focus-visible:outline-focus active:scale-95"
                        >
                          <X aria-hidden="true" className="size-4" />
                          <span className="sr-only">
                            Sacar la franja de {slot.startTime} a {slot.endTime}
                          </span>
                        </button>
                      </div>
                      {errors[slot.key] ? (
                        <p role="alert" className="text-caption font-medium text-danger">
                          {errors[slot.key]}
                        </p>
                      ) : null}
                    </motion.div>
                  ))}
                </AnimatePresence>
                <div className="flex flex-wrap gap-1">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => addSlot(weekday)}
                    className="-ml-3 self-start text-ink-muted hover:text-ink"
                  >
                    <Plus aria-hidden="true" className="size-4" />
                    Agregar franja
                  </Button>
                  {index > 0 ? (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => copyPrevious(weekday, index)}
                      className="text-ink-muted hover:text-ink"
                    >
                      <Copy aria-hidden="true" className="size-4" />
                      Igual que el {DAYS[index - 1].label.toLowerCase()}
                    </Button>
                  ) : null}
                </div>
              </div>
            </li>
          );
        })}
      </ul>

      {/* La barra de guardar aparece solo cuando hay cambios sin guardar. */}
      <div className="sticky bottom-sticky-safe z-10 flex min-h-11 justify-end">
        <AnimatePresence>
          {dirty || pending ? (
            <motion.div
              initial={{ opacity: 0, y: 8, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1, transition: transition.snappy }}
              exit={{ opacity: 0, y: 4, transition: transition.exit }}
              className="flex items-center gap-3 rounded-lg border border-line bg-surface-raised p-2 pl-4 shadow-raise"
            >
              <span className="text-caption text-ink-muted">Tenés cambios sin guardar</span>
              <Button onClick={save} loading={pending}>
                Guardar horarios
              </Button>
            </motion.div>
          ) : null}
        </AnimatePresence>
      </div>

      <Notice notice={notice} onDismiss={() => setNotice(null)} />
    </section>
  );
}
