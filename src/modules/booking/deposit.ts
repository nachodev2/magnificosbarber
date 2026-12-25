import "server-only";
import { asc, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { appointments } from "@/lib/db/schema";
import { canTransition } from "@/modules/appointments/status";
import type { PaymentUpdate } from "@/modules/payments";
import { groupFilter } from "./group";
import { notifyConfirmed } from "./notify";

/**
 * Lo llaman el webhook de Mercado Pago y la confirmación de transferencias. Idempotente.
 * Un pago cubre todos los turnos del grupo.
 * - approved + pendiente_pago → confirmado (y mail).
 * - approved + vencido (pagó tarde): si el horario sigue libre, se confirma igual;
 *   si ya lo tomó otro, queda anotado para que el admin lo resuelva a mano.
 * - Rechazos: no se hace nada; el bloqueo vence solo y el horario se libera.
 */
export async function onDepositPaymentUpdate(update: PaymentUpdate & { appointmentId: string }) {
  if (update.status !== "approved") return;
  const source = update.mpPaymentId === "transferencia" ? "transferencia" : `MP ${update.mpPaymentId}`;

  const leadConfirmed = await db.transaction(async (tx) => {
    const [lead] = await tx
      .select({ id: appointments.id, groupId: appointments.groupId })
      .from(appointments)
      .where(eq(appointments.id, update.appointmentId));
    if (!lead) return false;
    const group = await tx
      .select({ id: appointments.id, status: appointments.status, notes: appointments.notes })
      .from(appointments)
      .where(groupFilter(lead))
      .orderBy(asc(appointments.guestNumber))
      .for("update");

    let confirmed = false;
    for (const a of group) {
      const isLead = a.id === lead.id;
      if (a.status === "confirmado") {
        confirmed ||= isLead; // reintento del webhook: reenviar el mail si faltó (dedupe)
        continue;
      }
      const note = (text: string) =>
        tx.update(appointments).set({ notes: appendNote(a.notes, text) }).where(eq(appointments.id, a.id));
      if (!canTransition(a.status, "confirmado")) {
        await note(`Seña pagada (${source}) con el turno ${a.status}.`);
        continue;
      }
      try {
        // Transacción anidada = savepoint: si choca con otro turno, se deshace solo este update.
        await tx.transaction(async (sp) => {
          await sp
            .update(appointments)
            .set({ status: "confirmado", holdExpiresAt: null })
            .where(eq(appointments.id, a.id));
        });
        confirmed ||= isLead;
      } catch (error) {
        const code = (error as { code?: string; cause?: { code?: string } }).cause?.code ?? (error as { code?: string }).code;
        // 23P01: el horario se ocupó. 23505: ya usó el beneficio en otro turno.
        if (code !== "23P01" && code !== "23505") throw error;
        await note(`Seña pagada tarde (${source}) y el horario ya estaba tomado. Devolver la seña o reprogramar.`);
      }
    }
    return confirmed;
  });

  if (leadConfirmed) await notifyConfirmed(update.appointmentId);
}

function appendNote(current: string | null, note: string) {
  if (current?.includes(note)) return current; // los reintentos del webhook no repiten la nota
  return current ? `${current}\n${note}` : note;
}
