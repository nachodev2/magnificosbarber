import "server-only";
import type { Tx } from "@/lib/db";
import { notifications } from "@/lib/db/schema";
import { formatDay, formatTime } from "@/lib/format";

type Kind = "corte_gratis_perdido" | "turno_cancelado";

/**
 * Deja el SMS en la cola (`notifications`, estado pendiente). Lo envía el módulo de avisos
 * (Twilio). `dedupe_key` único: si la acción se repite, no se encola dos veces.
 */
export async function queueCustomerSms(
  tx: Tx,
  kind: Kind,
  appointment: { id: string; startsAt: Date; customerPhone: string; customerName: string | null },
) {
  const name = appointment.customerName?.split(" ")[0];
  const when = `${formatDay(appointment.startsAt).replace(",", "")} a las ${formatTime(appointment.startsAt)}`;
  const body =
    kind === "corte_gratis_perdido"
      ? `Magníficos Barber: ${name ? `${name}, n` : "N"}o llegaste a tu turno del ${when} y perdiste el beneficio de la tarjeta: volvés a juntar cortes desde cero.`
      : `Magníficos Barber: ${name ? `${name}, t` : "T"}u turno del ${when} se canceló. Escribinos para reprogramarlo.`;
  await tx
    .insert(notifications)
    .values({
      kind,
      toPhone: appointment.customerPhone,
      body,
      dedupeKey: `${kind}:${appointment.id}`,
      appointmentId: appointment.id,
    })
    .onConflictDoNothing({ target: notifications.dedupeKey });
}
