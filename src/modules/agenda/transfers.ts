import "server-only";
import { aliasedTable, and, desc, eq, gt, inArray, isNotNull, notExists, or, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { manageUrl } from "@/modules/booking";
import { appointments, auditLog, customers, notifications, orders, payments, services } from "@/lib/db/schema";

/** Acción del registro que saca una transferencia de la lista (la tocó el admin o el cliente ya lo vio). */
const RESOLVED = "resolver_transferencia";
const DAY = 24 * 60 * 60_000;

/**
 * Transferencias que necesitan que alguien las mire:
 * - "revisar": el cliente dijo que transfirió y la plata no se reconoció en la cuenta.
 * - "tarde": la plata entró, pero el turno ya se había liberado y no se pudo confirmar.
 * - "avisar": se confirmó, pero tardó y a la persona se le prometió un aviso que todavía no salió
 *   (no tiene mail ni hay WhatsApp automático) y no lo vio en la pantalla.
 * Un barbero ve solo las de sus turnos.
 */
export async function listTransfersToReview(ownBarberId: string | null) {
  const orderCustomers = aliasedTable(customers, "order_customers");
  const unresolved = notExists(
    db
      .select({ id: auditLog.id })
      .from(auditLog)
      .where(and(eq(auditLog.action, RESOLVED), eq(auditLog.entityId, sql`${payments.id}::text`))),
  );
  const rows = await db
    .select({
      id: payments.id,
      status: payments.status,
      dueCents: sql<number>`${payments.amountArs} * 100 - ${payments.centsOff}`.mapWith(Number),
      reportedAt: payments.reportedAt,
      customerName: sql<string | null>`coalesce(${customers.name}, ${orderCustomers.name})`,
      customerPhone: sql<string>`coalesce(${customers.phone}, ${orderCustomers.phone})`,
      appointmentStatus: appointments.status,
      startsAt: appointments.startsAt,
      appointmentId: payments.appointmentId,
      orderId: payments.orderId,
      serviceName: services.name,
    })
    .from(payments)
    .leftJoin(appointments, eq(appointments.id, payments.appointmentId))
    .leftJoin(customers, eq(customers.id, appointments.customerId))
    .leftJoin(services, eq(services.id, appointments.serviceId))
    .leftJoin(orders, eq(orders.id, payments.orderId))
    .leftJoin(orderCustomers, eq(orderCustomers.id, orders.customerId))
    .where(
      and(
        eq(payments.method, "transferencia"),
        ownBarberId ? eq(appointments.barberId, ownBarberId) : undefined,
        or(
          and(eq(payments.status, "pending"), isNotNull(payments.reportedAt), gt(payments.reportedAt, new Date(Date.now() - 4 * DAY))),
          and(
            eq(payments.status, "approved"),
            inArray(appointments.status, ["vencido", "cancelado"]),
            gt(payments.createdAt, new Date(Date.now() - 30 * DAY)),
            unresolved,
          ),
          and(
            eq(payments.status, "approved"),
            isNotNull(payments.reportedAt),
            sql`${payments.updatedAt} > ${payments.reportedAt} + interval '1 minute'`,
            gt(payments.updatedAt, new Date(Date.now() - 2 * DAY)),
            or(
              and(eq(appointments.status, "confirmado"), gt(appointments.startsAt, new Date())),
              eq(orders.status, "pagado"),
            ),
            notExists(
              db
                .select({ id: notifications.id })
                .from(notifications)
                .where(
                  and(
                    eq(notifications.appointmentId, payments.appointmentId),
                    eq(notifications.kind, "turno_confirmado"),
                    eq(notifications.status, "enviado"),
                  ),
                ),
            ),
            unresolved,
          ),
        ),
      ),
    )
    .orderBy(desc(payments.createdAt));

  return rows.map((r) => ({
    id: r.id,
    kind:
      r.status !== "approved"
        ? ("revisar" as const)
        : r.appointmentStatus === "vencido" || r.appointmentStatus === "cancelado"
          ? ("tarde" as const)
          : ("avisar" as const),
    /** Lo que ve el cliente: su turno o su pedido. */
    url: r.appointmentId ? manageUrl(r.appointmentId, true) : `${env.NEXT_PUBLIC_APP_URL}/tienda/pedido/${r.orderId}`,
    dueCents: r.dueCents,
    reportedAt: r.reportedAt?.toISOString() ?? null,
    customerName: r.customerName,
    customerPhone: r.customerPhone,
    /** null si es un pedido de la tienda. */
    startsAt: r.startsAt?.toISOString() ?? null,
    serviceName: r.serviceName,
  }));
}

export type TransferToReview = Awaited<ReturnType<typeof listTransfersToReview>>[number];
