"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import { formatDay, formatTime } from "@/lib/format";
import { SlotPicker } from "@/modules/booking/components/slot-picker";
import { todayLocal, toLocalDate } from "@/modules/booking/time";
import { getRescheduleSlots, type RescheduleDay } from "../actions";
import type { AgendaItem } from "../queries";

const WINDOW_DAYS = 45;

/** Mover un turno a otro horario libre del mismo barbero. Si el cliente tiene mail, le llega el aviso. */
export function RescheduleSheet({
  item,
  pending,
  onClose,
  onConfirm,
}: {
  item: AgendaItem | null;
  pending: boolean;
  onClose: () => void;
  onConfirm: (item: AgendaItem, startsAt: string) => void;
}) {
  // Se guarda el último turno para que el texto no desaparezca mientras la hoja se cierra.
  const [last, setLast] = useState(item);
  if (item && item !== last) setLast(item);
  const current = item ?? last;

  const [days, setDays] = useState<RescheduleDay[] | null>(null);
  const [date, setDate] = useState<string | null>(null);
  const [slot, setSlot] = useState<string | null>(null);
  const request = useRef(0);

  useEffect(() => {
    if (!item) return;
    const id = ++request.current;
    getRescheduleSlots(item.id, { from: todayLocal(), days: WINDOW_DAYS }).then((result) => {
      if (id !== request.current) return;
      const list = result ?? [];
      setDays(list);
      const today = toLocalDate(new Date(item.startsAt));
      setDate(list.find((d) => d.date === today && d.slots.length)?.date ?? list.find((d) => d.slots.length)?.date ?? null);
    });
  }, [item]);

  function close() {
    request.current++;
    setDays(null);
    setSlot(null);
    onClose();
  }

  const when = current
    ? `${formatDay(new Date(current.startsAt)).replace(",", "")} a las ${formatTime(new Date(current.startsAt))}`
    : "";

  return (
    <Sheet
      open={Boolean(item)}
      onOpenChange={(open) => !open && close()}
      title={`Reprogramar a ${current?.customerName ?? "el cliente"}`}
      description={`Hoy está para el ${when}. La seña sigue valiendo${current?.customerHasMail ? " y le avisamos por mail" : ". No tiene mail: avisale por WhatsApp"}.`}
    >
      <SlotPicker days={days} loading={days === null} date={date} onDateChange={setDate} slot={slot} onSlotChange={setSlot} />
      <div className="sticky bottom-0 -mx-4 flex flex-col-reverse gap-2 border-t border-line bg-surface-raised px-4 pt-4 sm:-mx-6 sm:flex-row sm:justify-end sm:px-6">
        <Button variant="secondary" onClick={close} disabled={pending}>
          Volver
        </Button>
        <Button
          loading={pending}
          disabled={!slot || slot === current?.startsAt}
          onClick={() => current && slot && onConfirm(current, slot)}
        >
          Mover a las {slot ? formatTime(new Date(slot)) : "–"}
        </Button>
      </div>
    </Sheet>
  );
}
