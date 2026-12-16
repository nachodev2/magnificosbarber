import type { BadgeTone } from "@/components/ui/badge";
import type { appointmentStatus } from "@/lib/db/schema";

export type AppointmentStatus = (typeof appointmentStatus.enumValues)[number];

/** Texto y tono de cada estado, para agenda, tarjeta y link del turno. */
export const APPOINTMENT_STATUS_UI: Record<AppointmentStatus, { label: string; tone: BadgeTone }> = {
  pendiente_pago: { label: "Falta la seña", tone: "pending" },
  confirmado: { label: "Confirmado", tone: "confirmed" },
  en_curso: { label: "En curso", tone: "active" },
  finalizado: { label: "Finalizado", tone: "done" },
  cancelado: { label: "Cancelado", tone: "danger" },
  ausente: { label: "No vino", tone: "danger" },
  vencido: { label: "Sin seña, liberado", tone: "neutral" },
};

/** Transiciones válidas. Cualquier cambio de estado en el servidor tiene que pasar por acá. */
export const APPOINTMENT_TRANSITIONS: Record<AppointmentStatus, readonly AppointmentStatus[]> = {
  pendiente_pago: ["confirmado", "vencido", "cancelado"],
  confirmado: ["en_curso", "cancelado", "ausente"],
  en_curso: ["finalizado"],
  finalizado: [],
  cancelado: [],
  ausente: [],
  // Solo si la seña se acredita tarde y el horario sigue libre (webhook de booking).
  vencido: ["confirmado"],
};

export function canTransition(from: AppointmentStatus, to: AppointmentStatus) {
  return APPOINTMENT_TRANSITIONS[from].includes(to);
}
