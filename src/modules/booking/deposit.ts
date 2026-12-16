import "server-only";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { appointments } from "@/lib/db/schema";
import { canTransition } from "@/modules/appointments/status";
import type { PaymentUpdate } from "@/modules/payments";
import { notifyConfirmed } from "./notify";

/**
 * Lo llama el webhook de Mercado Pago cuando cambia el pago de una seña. Idempotente.
 * - approved + pendiente_pago → confirmado (y mail).
 * - approved + vencido (pagó tarde): si el horario sigue libre, se confirma igual;
 *   si ya lo tomó otro, queda anotado para que el admin lo resuelva a mano.
 * - Rechazos: no se hace nada; el bloqueo vence solo y el horario se libera.
 */
export async function onDepositPaymentUpdate(update: PaymentUpdate & { appointmentId: string }) {
  if (update.status !== "approved") return;

  const confirmed = await db.transaction(async (tx) => {
    const [a] = await tx
      .select({ status: appointments.status, notes: appointments.notes })
      .from(appointments)
      .where(eq(appointments.id, update.appointmentId))
      .for("update");
    if (!a) return false;
    if (a.status === "confirmado") return true; // reintento del webhook: reenviar el mail si faltó (dedupe)
    if (!canTransition(a.status, "confirmado")) {
      await tx
        .update(appointments)
        .set({ notes: appendNote(a.notes, `Seña pagada (MP ${update.mpPaymentId}) con el turno ${a.status}.`) })
        .where(eq(appointments.id, update.appointmentId));
      return false;
    }
    try {
      // Transacción anidada = savepoint: si choca con otro turno, se deshace solo este update.
      await tx.transaction(async (sp) => {
        await sp
          .update(appointments)
          .set({ status: "confirmado", holdExpiresAt: null })
          .where(eq(appointments.id, update.appointmentId));
      });
      return true;
    } catch (error) {
      const code = (error as { code?: string; cause?: { code?: string } }).cause?.code ?? (error as { code?: string }).code;
      if (code !== "23P01") throw error;
      await tx
        .update(appointments)
        .set({
          notes: appendNote(
            a.notes,
            `Seña pagada tarde (MP ${update.mpPaymentId}) y el horario ya estaba tomado. Devolver la seña o reprogramar.`,
          ),
        })
        .where(eq(appointments.id, update.appointmentId));
      return false;
    }
  });

  if (confirmed) await notifyConfirmed(update.appointmentId);
}

function appendNote(current: string | null, note: string) {
  if (current?.includes(note)) return current; // los reintentos del webhook no repiten la nota
  return current ? `${current}\n${note}` : note;
}
