import "server-only";
import { after } from "next/server";
import type { Tx } from "@/lib/db";
import { formatDay, formatTime } from "@/lib/format";
import { enqueueSms, processSmsQueue } from "@/modules/notifications";

type Kind = "corte_gratis_perdido" | "turno_cancelado";

/**
 * Deja el SMS en la cola dentro de la transacción de la acción (si se revierte, no queda).
 * Después del commit la acción llama a `flushSmsQueue` para mandarlo ya; si falla, lo
 * reintenta el cron. `dedupe_key` único: si la acción se repite, no se encola dos veces.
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
  await enqueueSms(
    {
      kind,
      to: appointment.customerPhone,
      body,
      dedupeKey: `${kind}:${appointment.id}`,
      appointmentId: appointment.id,
    },
    tx,
  );
}

/** Manda lo encolado después de responder (no demora la acción del panel). */
export function flushSmsQueue() {
  after(() => processSmsQueue({ limit: 10 }).catch((e) => console.error("[agenda] envío de SMS", e)));
}
