import { BUSINESS_TIME_ZONE } from "@/lib/format";

/**
 * Fechas "de calendario" del local como string YYYY-MM-DD y horas HH:MM.
 * Las conversiones a instantes (Date, UTC) pasan siempre por acá, con la zona del negocio,
 * para que el servidor (UTC en Vercel) y el celular coincidan.
 */
export type LocalDate = string;

const ymd = new Intl.DateTimeFormat("en-CA", {
  timeZone: BUSINESS_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const offsetFmt = new Intl.DateTimeFormat("en-US", { timeZone: BUSINESS_TIME_ZONE, timeZoneName: "longOffset" });

/** Minutos de diferencia con UTC en ese instante (Tucumán: −180). */
function offsetMinutes(at: Date) {
  const name = offsetFmt.formatToParts(at).find((p) => p.type === "timeZoneName")?.value ?? "GMT";
  const m = /GMT([+-])(\d{2}):?(\d{2})?/.exec(name);
  if (!m) return 0;
  const sign = m[1] === "-" ? -1 : 1;
  return sign * (Number(m[2]) * 60 + Number(m[3] ?? 0));
}

/** Fecha local del negocio para un instante. */
export function toLocalDate(at: Date): LocalDate {
  return ymd.format(at);
}

export function todayLocal(): LocalDate {
  return toLocalDate(new Date());
}

/** "2026-12-17" + "10:30" (hora del local) → instante. */
export function localDateTimeToDate(date: LocalDate, time: string): Date {
  const guess = new Date(`${date}T${time.slice(0, 5)}:00Z`);
  return new Date(guess.getTime() - offsetMinutes(guess) * 60_000);
}

export function addDays(date: LocalDate, days: number): LocalDate {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** 0 = domingo … 6 = sábado. */
export function weekdayOf(date: LocalDate) {
  return new Date(`${date}T12:00:00Z`).getUTCDay();
}

/** "10:30:00" → 630 */
export function timeToMinutes(time: string) {
  const [h, m] = time.split(":").map(Number);
  return h * 60 + m;
}

export function isLocalDate(value: string): value is LocalDate {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(new Date(`${value}T12:00:00Z`).getTime());
}
