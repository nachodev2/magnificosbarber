import "server-only";
import { and, asc, eq, gte, lt, ne, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { appointments, barbers, customers, services } from "@/lib/db/schema";
import { manageUrl } from "@/modules/booking";
import { dayRange } from "./time";

/** Barbero vinculado al usuario del panel (para que un barbero vea solo lo suyo). */
export async function barberIdForUser(userId: string, role: string | null | undefined) {
  if (role === "admin") return null;
  const [row] = await db.select({ id: barbers.id }).from(barbers).where(eq(barbers.adminUserId, userId));
  // Un usuario barbero sin ficha vinculada no ve turnos de nadie.
  return row?.id ?? "00000000-0000-0000-0000-000000000000";
}

/** Turnos de [fromYmd, toYmd) en hora del negocio. No trae los `vencido` (seña no pagada). */
export async function listAppointments(fromYmd: string, toYmdExclusive: string, barberId: string | null) {
  const { start, end } = dayRange(fromYmd, toYmdExclusive);
  return db
    .select({
      id: appointments.id,
      startsAt: appointments.startsAt,
      endsAt: appointments.endsAt,
      status: appointments.status,
      isFree: appointments.isFree,
      discountPercent: appointments.discountPercent,
      rewardText: appointments.rewardText,
      groupId: appointments.groupId,
      guestNumber: appointments.guestNumber,
      /** Transferencia de la reserva que todavía no se confirmó (la paga el titular por todos). */
      pendingTransferId: sql<string | null>`(
        select p.id from payments p
        join appointments lead on lead.id = p.appointment_id
        where p.method = 'transferencia' and p.status = 'pending' and lead.guest_number = 0
          and (lead.id = ${appointments.id} or lead.group_id = ${appointments.groupId})
        limit 1
      )`,
      priceArs: appointments.priceArs,
      depositArs: appointments.depositArs,
      startedAt: appointments.startedAt,
      finishedAt: appointments.finishedAt,
      notes: appointments.notes,
      customerId: customers.id,
      customerName: customers.name,
      customerPhone: customers.phone,
      customerHasMail: sql<boolean>`${customers.email} is not null`,
      serviceName: services.name,
      serviceDurationMin: services.durationMin,
      barberId: barbers.id,
      barberName: barbers.name,
    })
    .from(appointments)
    .innerJoin(customers, eq(customers.id, appointments.customerId))
    .innerJoin(services, eq(services.id, appointments.serviceId))
    .innerJoin(barbers, eq(barbers.id, appointments.barberId))
    .where(
      and(
        gte(appointments.startsAt, start),
        lt(appointments.startsAt, end),
        ne(appointments.status, "vencido"),
        barberId ? eq(appointments.barberId, barberId) : undefined,
      ),
    )
    .orderBy(asc(appointments.startsAt));
}

export type AgendaAppointment = Awaited<ReturnType<typeof listAppointments>>[number];

/** Versión serializable para los componentes de cliente (fechas en ISO). */
export function serializeAppointment(a: AgendaAppointment) {
  return {
    ...a,
    startsAt: a.startsAt.toISOString(),
    endsAt: a.endsAt.toISOString(),
    startedAt: a.startedAt?.toISOString() ?? null,
    finishedAt: a.finishedAt?.toISOString() ?? null,
    manageUrl: manageUrl(a.id, true),
  };
}

export type AgendaItem = ReturnType<typeof serializeAppointment>;

export async function countActiveBarbers() {
  const rows = await db.select({ id: barbers.id }).from(barbers).where(eq(barbers.active, true));
  return rows.length;
}
