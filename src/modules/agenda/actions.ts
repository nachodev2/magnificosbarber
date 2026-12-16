"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { requireStaff } from "@/lib/auth/session";
import { db, type Tx } from "@/lib/db";
import { appointments, auditLog, customers } from "@/lib/db/schema";
import { canTransition, type AppointmentStatus } from "@/modules/appointments/status";
import { type ActionState, failure, success } from "@/modules/catalog/action-state";
import { idSchema } from "@/modules/catalog/schemas";
import { recordFinishedAppointment, recordNoShow } from "@/modules/loyalty";
import { queueCustomerSms } from "./notify";
import { barberIdForUser } from "./queries";

type Locked = {
  id: string;
  status: AppointmentStatus;
  barberId: string;
  startsAt: Date;
  startedAt: Date | null;
  isFree: boolean;
  customerPhone: string;
  customerName: string | null;
};

/**
 * Bloquea la fila del turno (SELECT … FOR UPDATE) dentro de la transacción, para que
 * dos toques seguidos o dos pestañas no apliquen el mismo cambio dos veces.
 */
async function lockAppointment(tx: Tx, id: string): Promise<Locked | undefined> {
  const [row] = await tx
    .select({
      id: appointments.id,
      status: appointments.status,
      barberId: appointments.barberId,
      startsAt: appointments.startsAt,
      startedAt: appointments.startedAt,
      isFree: appointments.isFree,
      customerPhone: customers.phone,
      customerName: customers.name,
    })
    .from(appointments)
    .innerJoin(customers, eq(customers.id, appointments.customerId))
    .where(eq(appointments.id, id))
    .for("update", { of: appointments });
  return row;
}

async function guard(id: string) {
  const session = await requireStaff();
  const parsed = idSchema.safeParse(id);
  const ownBarberId = await barberIdForUser(session.user.id, session.user.role);
  return { session, appointmentId: parsed.success ? parsed.data : null, ownBarberId };
}

function revalidateAgenda() {
  revalidatePath("/admin");
  revalidatePath("/admin/clientes", "layout");
  revalidatePath("/admin/estadisticas");
}

const NOT_FOUND = "No encontramos ese turno. Actualizá la agenda.";

export async function startAppointment(id: string): Promise<ActionState> {
  const { session, appointmentId, ownBarberId } = await guard(id);
  if (!appointmentId) return failure(NOT_FOUND);

  const result = await db.transaction(async (tx) => {
    const appt = await lockAppointment(tx, appointmentId);
    if (!appt || (ownBarberId && appt.barberId !== ownBarberId)) return failure(NOT_FOUND);
    if (appt.status === "en_curso") return success("El corte ya estaba en curso.");
    if (!canTransition(appt.status, "en_curso")) {
      return failure(appt.status === "pendiente_pago" ? "Todavía no pagó la seña." : "Este turno ya no se puede empezar.");
    }
    await tx.update(appointments).set({ status: "en_curso", startedAt: new Date() }).where(eq(appointments.id, appt.id));
    await tx.insert(auditLog).values({ actorId: session.user.id, action: "empezar", entity: "appointment", entityId: appt.id });
    return success("Arrancó el corte.");
  });
  revalidateAgenda();
  return result;
}

export async function finishAppointment(id: string): Promise<ActionState> {
  const { session, appointmentId, ownBarberId } = await guard(id);
  if (!appointmentId) return failure(NOT_FOUND);

  const result = await db.transaction(async (tx) => {
    const appt = await lockAppointment(tx, appointmentId);
    if (!appt || (ownBarberId && appt.barberId !== ownBarberId)) return failure(NOT_FOUND);
    // Idempotente: si ya estaba finalizado no suma de nuevo (además lo garantiza el índice único).
    if (appt.status === "finalizado") return success("Ya estaba finalizado.");
    if (!canTransition(appt.status, "finalizado")) return failure("Primero tocá “Empezar corte”.");
    const finishedAt = new Date();
    await tx.update(appointments).set({ status: "finalizado", finishedAt }).where(eq(appointments.id, appt.id));
    await recordFinishedAppointment(appt.id, tx);
    await tx.insert(auditLog).values({ actorId: session.user.id, action: "finalizar", entity: "appointment", entityId: appt.id });
    return success(appt.isFree ? "Corte gratis canjeado." : "Corte finalizado y sumado a la tarjeta.");
  });
  revalidateAgenda();
  return result;
}

export async function markNoShow(id: string): Promise<ActionState> {
  const { session, appointmentId, ownBarberId } = await guard(id);
  if (!appointmentId) return failure(NOT_FOUND);

  const result = await db.transaction(async (tx) => {
    const appt = await lockAppointment(tx, appointmentId);
    if (!appt || (ownBarberId && appt.barberId !== ownBarberId)) return failure(NOT_FOUND);
    if (appt.status === "ausente") return success("Ya estaba marcado como ausente.");
    if (!canTransition(appt.status, "ausente")) return failure("Este turno ya no se puede marcar como ausente.");
    if (appt.startsAt.getTime() > Date.now()) return failure("Todavía no llegó la hora del turno.");
    await tx.update(appointments).set({ status: "ausente" }).where(eq(appointments.id, appt.id));
    const { lostFree } = await recordNoShow(appt.id, tx);
    if (lostFree) await queueCustomerSms(tx, "corte_gratis_perdido", appt);
    await tx.insert(auditLog).values({ actorId: session.user.id, action: "ausente", entity: "appointment", entityId: appt.id, data: { lostFree } });
    return success(lostFree ? "Marcado como ausente. Perdió el corte gratis y le avisamos por SMS." : "Marcado como ausente.");
  });
  revalidateAgenda();
  return result;
}

export async function cancelAppointment(id: string): Promise<ActionState> {
  const { session, appointmentId, ownBarberId } = await guard(id);
  if (!appointmentId) return failure(NOT_FOUND);

  const result = await db.transaction(async (tx) => {
    const appt = await lockAppointment(tx, appointmentId);
    if (!appt || (ownBarberId && appt.barberId !== ownBarberId)) return failure(NOT_FOUND);
    if (appt.status === "cancelado") return success("Ya estaba cancelado.");
    if (!canTransition(appt.status, "cancelado")) return failure("Este turno ya no se puede cancelar.");
    await tx
      .update(appointments)
      .set({ status: "cancelado", cancelledAt: new Date(), cancelledBy: "admin" })
      .where(eq(appointments.id, appt.id));
    if (appt.status === "confirmado") await queueCustomerSms(tx, "turno_cancelado", appt);
    await tx.insert(auditLog).values({ actorId: session.user.id, action: "cancelar", entity: "appointment", entityId: appt.id });
    return success("Turno cancelado. El horario quedó libre.");
  });
  revalidateAgenda();
  return result;
}
