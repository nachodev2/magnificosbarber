/**
 * Formatos compartidos (es-AR). La zona horaria del negocio es fija: Tucumán no tiene
 * horario de verano, pero igual se formatea siempre con timeZone explícito para que
 * el servidor (UTC en Vercel) y el celular muestren lo mismo.
 */
export const BUSINESS_TIME_ZONE = "America/Argentina/Tucuman";

const ars = new Intl.NumberFormat("es-AR", {
  style: "currency",
  currency: "ARS",
  maximumFractionDigits: 0,
});

/** 12000 → "$ 12.000" */
export function formatArs(amount: number) {
  return ars.format(amount);
}

const arsCents = new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS", minimumFractionDigits: 2 });

/** 359987 → "$ 3.599,87". Solo para transferencias: ahí los centavos importan. */
export function formatArsCents(cents: number) {
  return arsCents.format(cents / 100);
}

/** "martes 17 de diciembre" */
export function formatDay(date: Date) {
  return new Intl.DateTimeFormat("es-AR", {
    timeZone: BUSINESS_TIME_ZONE,
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(date);
}

/** "18:30" */
export function formatTime(date: Date) {
  return new Intl.DateTimeFormat("es-AR", {
    timeZone: BUSINESS_TIME_ZONE,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
}

/** 45 → "45 min" · 90 → "1 h 30 min" */
export function formatDuration(minutes: number) {
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
}

/** "12 dic 2026" (historiales y listados) */
export function formatShortDate(date: Date) {
  const parts = new Intl.DateTimeFormat("es-AR", {
    timeZone: BUSINESS_TIME_ZONE,
    day: "numeric",
    month: "short",
    year: "numeric",
  }).formatToParts(date);
  const get = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value ?? "";
  return `${get("day")} ${get("month").replace(".", "")} ${get("year")}`;
}

/** "12/24": mes y año cortos, como el "desde" de una tarjeta. */
export function formatMonthYear(date: Date) {
  return new Intl.DateTimeFormat("es-AR", { month: "2-digit", year: "2-digit", timeZone: BUSINESS_TIME_ZONE }).format(date);
}
