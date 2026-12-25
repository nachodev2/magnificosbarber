import "server-only";
import { aliasedTable, and, desc, eq, gt, inArray, isNotNull, notExists, or, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { appointments, auditLog, customers, orders, payments, services } from "@/lib/db/schema";

const DAY = 24 * 60 * 60_000;

/**
 * Transferencias que necesitan que alguien las mire:
 * - "revisar": el cliente dijo que transfirió y la plata no se reconoció en la cuenta.
 * - "tarde": la plata entró, pero el turno ya se había liberado y no se pudo confirmar.
 * Un barbero ve solo las de sus turnos.
 */
export async function listTransfersToReview(ownBarberId: string | null) {
  const orderCustomers = aliasedTable(customers, "order_customers");
  const rows = await db
    .select({
      id: payments.id,
      status: payments.status,
      dueCents: sql<number>`${payments.amountArs} * 100 - ${payments.centsOff}`.mapWith(Number),
      reportedAt: payments.reportedAt,
      customerName: sql<string | null>`coalesce(${customers.name}, ${orderCustomers.name})`,
      customerPhone: sql<string>`coalesce(${customers.phone}, ${orderCustomers.phone})`,
      startsAt: appointments.startsAt,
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
            notExists(
              db
                .select({ id: auditLog.id })
                .from(auditLog)
                .where(and(eq(auditLog.action, "resolver_transferencia"), eq(auditLog.entityId, sql`${payments.id}::text`))),
            ),
          ),
        ),
      ),
    )
    .orderBy(desc(payments.createdAt));

  return rows.map((r) => ({
    id: r.id,
    kind: r.status === "approved" ? ("tarde" as const) : ("revisar" as const),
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
