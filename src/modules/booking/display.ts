import { formatDay, formatTime } from "@/lib/format";

/**
 * Formatos del flujo de reserva que corren también en el cliente.
 * Las fechas "de calendario" (YYYY-MM-DD) se anclan al mediodía de Tucumán (15:00 UTC)
 * para que ningún huso las corra de día.
 */
const anchor = (date: string) => new Date(`${date}T15:00:00Z`);

const weekdayShort = new Intl.DateTimeFormat("es-AR", { weekday: "short", timeZone: "UTC" });
const monthShort = new Intl.DateTimeFormat("es-AR", { month: "short", timeZone: "UTC" });

export function dayParts(date: string) {
  const d = new Date(`${date}T12:00:00Z`);
  return {
    weekday: weekdayShort.format(d).replace(".", ""),
    day: String(d.getUTCDate()),
    month: monthShort.format(d).replace(".", ""),
  };
}

/** formatDay sin la coma de Intl: "martes 17 de diciembre". */
export function dayText(at: Date) {
  return formatDay(at).replace(",", "");
}

/** "martes 17 de diciembre" para una fecha de calendario. */
export function longDay(date: string) {
  return dayText(anchor(date));
}

/** "el martes 17 de diciembre a las 18:30" */
export function whenText(startsAt: Date | string) {
  const d = typeof startsAt === "string" ? new Date(startsAt) : startsAt;
  return `el ${dayText(d)} a las ${formatTime(d)}`;
}

/** "Martes 17 de diciembre a las 18:30" (para encabezar una fila). */
export function whenTitle(startsAt: Date | string) {
  return capitalize(whenText(startsAt).replace(/^el /, ""));
}

export function capitalize(text: string) {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("");
}
