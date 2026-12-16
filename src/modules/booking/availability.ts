import { localDateTimeToDate, timeToMinutes, weekdayOf, type LocalDate } from "./time";

/**
 * Cálculo puro de horarios libres (sin base de datos), para poder razonarlo y testearlo.
 * Todo en minutos desde la medianoche local del día.
 */
export type ScheduleRow = { barberId: string; weekday: number; startTime: string; endTime: string };
export type ExceptionRow = {
  barberId: string | null;
  date: LocalDate;
  kind: "bloqueo" | "apertura_extra";
  startTime: string | null;
  endTime: string | null;
};
export type BusyRange = { barberId: string; startsAt: Date; endsAt: Date };

type Range = [number, number];

function subtract(ranges: Range[], cut: Range): Range[] {
  const out: Range[] = [];
  for (const [s, e] of ranges) {
    if (cut[1] <= s || cut[0] >= e) {
      out.push([s, e]);
      continue;
    }
    if (cut[0] > s) out.push([s, cut[0]]);
    if (cut[1] < e) out.push([cut[1], e]);
  }
  return out;
}

function merge(ranges: Range[]): Range[] {
  const sorted = [...ranges].sort((a, b) => a[0] - b[0]);
  const out: Range[] = [];
  for (const r of sorted) {
    const last = out.at(-1);
    if (last && r[0] <= last[1]) last[1] = Math.max(last[1], r[1]);
    else out.push([...r]);
  }
  return out;
}

/** Franjas abiertas de un barbero en un día: horario semanal + aperturas extra − bloqueos. */
export function openRanges(barberId: string, date: LocalDate, schedules: ScheduleRow[], exceptions: ExceptionRow[]): Range[] {
  const weekday = weekdayOf(date);
  const mine = exceptions.filter((e) => e.date === date && (e.barberId === null || e.barberId === barberId));

  let ranges: Range[] = schedules
    .filter((s) => s.barberId === barberId && s.weekday === weekday)
    .map((s) => [timeToMinutes(s.startTime), timeToMinutes(s.endTime)]);

  for (const e of mine) {
    if (e.kind === "apertura_extra" && e.startTime && e.endTime) {
      ranges.push([timeToMinutes(e.startTime), timeToMinutes(e.endTime)]);
    }
  }
  ranges = merge(ranges);

  for (const e of mine) {
    if (e.kind !== "bloqueo") continue;
    ranges = e.startTime && e.endTime ? subtract(ranges, [timeToMinutes(e.startTime), timeToMinutes(e.endTime)]) : [];
  }
  return ranges;
}

export type Slot = { startsAt: Date; endsAt: Date; barberIds: string[] };

/**
 * Horarios en los que entra el servicio completo para cada barbero, sin pisar turnos
 * ni bloqueos y respetando la anticipación mínima. Si hay varios barberos, cada slot
 * dice cuáles lo pueden tomar (para "primero disponible").
 */
export function computeSlots(opts: {
  date: LocalDate;
  barberIds: string[];
  durationMin: number;
  stepMin: number;
  notBefore: Date;
  schedules: ScheduleRow[];
  exceptions: ExceptionRow[];
  busy: BusyRange[];
}): Slot[] {
  const byStart = new Map<number, Slot>();
  const midnight = localDateTimeToDate(opts.date, "00:00").getTime();

  for (const barberId of opts.barberIds) {
    const busy = opts.busy.filter((b) => b.barberId === barberId);
    for (const [open, close] of openRanges(barberId, opts.date, opts.schedules, opts.exceptions)) {
      for (let start = open; start + opts.durationMin <= close; start += opts.stepMin) {
        const startsAt = new Date(midnight + start * 60_000);
        const endsAt = new Date(startsAt.getTime() + opts.durationMin * 60_000);
        if (startsAt < opts.notBefore) continue;
        if (busy.some((b) => b.startsAt < endsAt && b.endsAt > startsAt)) continue;
        const key = startsAt.getTime();
        const slot = byStart.get(key);
        if (slot) slot.barberIds.push(barberId);
        else byStart.set(key, { startsAt, endsAt, barberIds: [barberId] });
      }
    }
  }
  return [...byStart.values()].sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());
}
