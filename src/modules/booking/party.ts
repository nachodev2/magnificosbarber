/**
 * Reparto de un grupo (titular y acompañantes) en los horarios libres de un día.
 * Puro y sin fechas del servidor: lo usan el selector (para mostrar los horarios) y la reserva.
 */
export type PartySlot = { startsAt: number; barberIds: string[] };
export type PartyTurn = { startsAt: number; barberId: string };

/**
 * El titular va en el horario elegido y cada acompañante toma el primer lugar libre que sigue,
 * salteando los ocupados: con turnos de una hora, 11:00 para tres con las 12:00 tomadas da
 * 11:00, 13:00 y 14:00. Con varios barberos ("primero disponible") pueden atenderse a la vez.
 * Devuelve null si ese día no entran todos, o si alguno tendría que esperar demasiado (ej. a que el
 * local vuelva a abrir a la tarde).
 */
/** Cuánto puede pasar, como mucho, entre que termina uno y empieza el siguiente. */
const MAX_WAIT_MS = 2 * 60 * 60_000;

export function planParty(slots: PartySlot[], startsAt: number, people: number, durationMin: number): PartyTurn[] | null {
  const duration = durationMin * 60_000;
  const turns: PartyTurn[] = [];
  const isFree = (barberId: string, at: number) =>
    turns.every((t) => t.barberId !== barberId || at >= t.startsAt + duration || at + duration <= t.startsAt);

  for (const slot of slots) {
    if (slot.startsAt < startsAt) continue;
    if (turns.length === 0 && slot.startsAt !== startsAt) return null;
    if (turns.length && slot.startsAt - (turns[turns.length - 1].startsAt + duration) > MAX_WAIT_MS) return null;
    for (const barberId of slot.barberIds) {
      if (turns.length < people && isFree(barberId, slot.startsAt)) turns.push({ startsAt: slot.startsAt, barberId });
    }
    if (turns.length === people) return turns;
  }
  return null;
}
