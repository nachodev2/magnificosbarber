import { BUSINESS_TIME_ZONE } from "@/lib/format";

/**
 * Fechas del negocio. En la base todo es UTC; "el día" de la agenda es el día en Tucumán.
 * Se calcula el desfasaje con Intl (sin asumir −03:00) por si Argentina vuelve a tener horario de verano.
 */

const partsFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: BUSINESS_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

function zonedParts(date: Date) {
  const map = Object.fromEntries(partsFormatter.formatToParts(date).map((p) => [p.type, p.value]));
  return {
    year: Number(map.year),
    month: Number(map.month),
    day: Number(map.day),
    hour: Number(map.hour),
    minute: Number(map.minute),
    second: Number(map.second),
  };
}

/** "2026-12-16" del día de `date` en Tucumán. */
export function toYmd(date: Date) {
  const p = zonedParts(date);
  return `${p.year}-${String(p.month).padStart(2, "0")}-${String(p.day).padStart(2, "0")}`;
}

export function isYmd(value: unknown): value is string {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`));
}

/** Instante UTC de "ymd hh:mm" en hora de Tucumán. */
export function zonedToUtc(ymd: string, time = "00:00") {
  const [y, m, d] = ymd.split("-").map(Number);
  const [hh, mm] = time.split(":").map(Number);
  const guess = Date.UTC(y, m - 1, d, hh, mm);
  const p = zonedParts(new Date(guess));
  const asIfUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return new Date(guess - (asIfUtc - guess));
}

/** Suma días a una fecha "YYYY-MM-DD" (calendario puro, sin zonas). */
export function addDays(ymd: string, days: number) {
  const date = new Date(`${ymd}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/** 0 = domingo … 6 = sábado. */
export function weekdayOf(ymd: string) {
  return new Date(`${ymd}T12:00:00Z`).getUTCDay();
}

/** Lunes de la semana de `ymd` (la semana de la agenda arranca el lunes). */
export function startOfWeek(ymd: string) {
  const wd = weekdayOf(ymd);
  return addDays(ymd, wd === 0 ? -6 : 1 - wd);
}

/** [inicio, fin) en UTC del rango de días [fromYmd, toYmd). */
export function dayRange(fromYmd: string, toYmdExclusive: string) {
  return { start: zonedToUtc(fromYmd), end: zonedToUtc(toYmdExclusive) };
}

/** Fecha "YYYY-MM-DD" como Date al mediodía UTC, para formatear con formatDay sin correrse de día. */
export function ymdToDate(ymd: string) {
  return new Date(`${ymd}T15:00:00Z`);
}
