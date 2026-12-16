import type { AppointmentStatus } from "@/modules/appointments/status";

/**
 * Reglas de cancelación y reprogramación (decisión de Tomas, 16-dic):
 * un turno con la seña pagada NO se cancela, ni el cliente ni el barbero: solo se reprograma.
 * Los turnos sin seña (corte gratis o servicio sin seña) se pueden cancelar, y un turno
 * que todavía no pagó la seña se puede soltar (libera el horario).
 * Puro: lo usan el servidor y la UI.
 */
type Rulable = { status: AppointmentStatus; depositArs: number; isFree: boolean; startsAt: Date | string };

export function hasPaidDeposit(a: Pick<Rulable, "status" | "depositArs" | "isFree">) {
  return !a.isFree && a.depositArs > 0 && (a.status === "confirmado" || a.status === "en_curso");
}

export function canCancel(a: Rulable, now = new Date()) {
  if (new Date(a.startsAt) <= now) return false;
  if (a.status === "pendiente_pago") return true;
  return a.status === "confirmado" && !hasPaidDeposit(a);
}

/** El cliente reprograma hasta `noticeMinutes` antes; el panel, hasta la hora del turno. */
export function canReschedule(a: Rulable, noticeMinutes: number, now = new Date()) {
  return a.status === "confirmado" && new Date(a.startsAt).getTime() > now.getTime() + noticeMinutes * 60_000;
}
