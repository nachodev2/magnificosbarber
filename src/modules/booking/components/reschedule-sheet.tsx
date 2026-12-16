"use client";

import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState, useTransition } from "react";
import { Button, Sheet } from "@/components/ui";
import { transition } from "@/lib/motion";
import { getRescheduleOptionsAction, rescheduleByTokenAction, type DayDTO } from "../actions";
import { whenText, whenTitle } from "../display";
import { todayLocal, toLocalDate } from "../time";
import { SlotPicker } from "./slot-picker";

const WINDOW_DAYS = 30;

/**
 * Mover el turno a otro horario del mismo barbero. Los horarios se piden al abrir
 * y el servidor vuelve a validar todo al confirmar.
 */
export function RescheduleSheet({
  open,
  onOpenChange,
  token,
  currentStartsAt,
  onDone,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  token: string;
  currentStartsAt: string;
  onDone: (startsAt: string) => void;
}) {
  const [days, setDays] = useState<DayDTO[] | null>(null);
  const [date, setDate] = useState<string | null>(null);
  const [slot, setSlot] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, startSaving] = useTransition();

  const request = useRef(0);
  function fetchDays() {
    const id = ++request.current;
    return getRescheduleOptionsAction({ token, from: todayLocal(), days: WINDOW_DAYS }).then((result) => {
      if (id !== request.current) return;
      setDays(result);
      const current = toLocalDate(new Date(currentStartsAt));
      setDate(result.find((d) => d.date === current && d.slots.length)?.date ?? result.find((d) => d.slots.length)?.date ?? null);
    });
  }

  // Al abrir, trae los horarios (el setState ocurre cuando llega la respuesta).
  useEffect(() => {
    if (open) fetchDays();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  function handleOpenChange(next: boolean) {
    if (!next) {
      setDays(null);
      setSlot(null);
      setError(null);
    }
    onOpenChange(next);
  }

  function confirm() {
    if (!slot) return;
    setError(null);
    startSaving(async () => {
      const res = await rescheduleByTokenAction({ token, startsAt: slot });
      if (res.ok) {
        onDone(slot);
        setDays(null);
        setSlot(null);
        return;
      }
      setError(res.error);
      if (res.code === "slot_taken") {
        setSlot(null);
        setDays(null);
        fetchDays();
      }
    });
  }

  const sameAsNow = slot === new Date(currentStartsAt).toISOString();

  return (
    <Sheet
      open={open}
      onOpenChange={handleOpenChange}
      title="Reprogramar turno"
      description={`Hoy está para el ${whenText(currentStartsAt).replace(/^el /, "")}. La seña sigue valiendo.`}
    >
      <SlotPicker
        days={days}
        loading={days === null}
        date={date}
        onDateChange={(d) => {
          setDate(d);
          setError(null);
        }}
        slot={slot}
        onSlotChange={(s) => {
          setSlot(s);
          setError(null);
        }}
      />
      {error ? (
        <p role="alert" className="text-label text-danger">
          {error}
        </p>
      ) : null}
      <AnimatePresence initial={false}>
        {slot && !sameAsNow ? (
          <motion.p
            key={slot}
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0, transition: transition.enter }}
            exit={{ opacity: 0, transition: transition.exit }}
            className="text-body text-ink"
            aria-live="polite"
          >
            Pasa al <span className="font-semibold">{whenTitle(slot).replace(/^./, (c) => c.toLowerCase())}</span>.
          </motion.p>
        ) : null}
      </AnimatePresence>
      <div className="sticky bottom-0 -mx-4 flex flex-col-reverse gap-3 border-t border-line bg-surface-raised px-4 pt-4 sm:-mx-6 sm:flex-row sm:justify-end sm:px-6">
        <Button variant="secondary" onClick={() => handleOpenChange(false)}>
          Dejarlo como está
        </Button>
        <Button loading={saving} disabled={!slot || sameAsNow} onClick={confirm}>
          Confirmar nuevo horario
        </Button>
      </div>
    </Sheet>
  );
}
