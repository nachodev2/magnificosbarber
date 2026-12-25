"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { paymentHandlers } from "@/app/api/webhooks/mercadopago/handlers";
import { requireStaff } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { appointments, auditLog, payments } from "@/lib/db/schema";
import { groupFilter } from "@/modules/booking";
import { type ActionState, failure, success } from "@/modules/catalog/action-state";
import { idSchema } from "@/modules/catalog/schemas";
import { rejectTransfer, settleTransfer } from "@/modules/payments";
import { barberIdForUser } from "./queries";

const NOT_FOUND = "No encontramos esa transferencia. Actualizá la agenda.";

/** Un barbero solo puede tocar las de sus turnos; los pedidos de la tienda son del admin. */
async function guard(paymentId: string) {
  const session = await requireStaff();
  const id = idSchema.safeParse(paymentId);
  if (!id.success) return null;
  const ownBarberId = await barberIdForUser(session.user.id, session.user.role);
  const [row] = await db
    .select({ id: payments.id, appointmentId: payments.appointmentId, barberId: appointments.barberId })
    .from(payments)
    .leftJoin(appointments, eq(appointments.id, payments.appointmentId))
    .where(and(eq(payments.id, id.data), eq(payments.method, "transferencia")));
  if (!row || (ownBarberId && row.barberId !== ownBarberId)) return null;
  return { userId: session.user.id, payment: row };
}

function revalidate() {
  revalidatePath("/admin", "layout");
}

/** "Llegó": el admin vio la plata en la cuenta. Confirma el turno (y sus acompañantes) o el pedido. */
export async function confirmTransfer(paymentId: string): Promise<ActionState> {
  const ctx = await guard(paymentId);
  if (!ctx) return failure(NOT_FOUND);
  const settled = await settleTransfer(ctx.payment.id, { confirmedBy: ctx.userId }, paymentHandlers);
  revalidate();
  if (!settled) return success("Esa transferencia ya estaba resuelta.");
  await db.insert(auditLog).values({ actorId: ctx.userId, action: "confirmar_transferencia", entity: "payment", entityId: ctx.payment.id });
  if (!ctx.payment.appointmentId) return success("Pago confirmado. El pedido quedó pagado.");
  const [appt] = await db
    .select({ status: appointments.status })
    .from(appointments)
    .where(eq(appointments.id, ctx.payment.appointmentId));
  return appt?.status === "confirmado"
    ? success("Pago confirmado. El turno quedó agendado.")
    : failure("Anotamos el pago, pero ese horario ya se ocupó. Escribile para darle otro o devolverle la plata.");
}

/** "No llegó": libera el horario o los productos. */
export async function declineTransfer(paymentId: string): Promise<ActionState> {
  const ctx = await guard(paymentId);
  if (!ctx) return failure(NOT_FOUND);
  const rejected = await rejectTransfer(ctx.payment.id);
  if (rejected?.appointmentId) {
    const [lead] = await db
      .select({ id: appointments.id, groupId: appointments.groupId })
      .from(appointments)
      .where(eq(appointments.id, rejected.appointmentId));
    await db
      .update(appointments)
      .set({ status: "cancelado", cancelledAt: new Date(), cancelledBy: "admin", holdExpiresAt: null })
      .where(and(groupFilter(lead), eq(appointments.status, "pendiente_pago")));
  } else if (rejected?.orderId) {
    await paymentHandlers.tienda({
      paymentId: ctx.payment.id,
      kind: "tienda",
      appointmentId: null,
      orderId: rejected.orderId,
      status: "cancelled",
      mpPaymentId: "transferencia",
      amountArs: 0,
    });
  }
  if (rejected) {
    await db.insert(auditLog).values({ actorId: ctx.userId, action: "rechazar_transferencia", entity: "payment", entityId: ctx.payment.id });
  }
  revalidate();
  return success(rejected?.orderId ? "Listo, los productos volvieron al stock." : "Listo, el horario quedó libre.");
}

/** La plata llegó tarde y el admin ya lo arregló con el cliente: la saca de la lista. */
export async function resolveLateTransfer(paymentId: string): Promise<ActionState> {
  const ctx = await guard(paymentId);
  if (!ctx) return failure(NOT_FOUND);
  await db.insert(auditLog).values({ actorId: ctx.userId, action: "resolver_transferencia", entity: "payment", entityId: ctx.payment.id });
  revalidate();
  return success("Listo, la sacamos de la lista.");
}
