import "server-only";
import { and, desc, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { appointments, barbers, customers, payments, services } from "@/lib/db/schema";
import { hashToken } from "./token";

/** Turno con todo lo que se muestra en el link privado y en los mails. */
export async function getAppointmentDetails(where: { id: string } | { token: string }) {
  const [row] = await db
    .select({
      id: appointments.id,
      status: appointments.status,
      startsAt: appointments.startsAt,
      endsAt: appointments.endsAt,
      isFree: appointments.isFree,
      discountPercent: appointments.discountPercent,
      rewardText: appointments.rewardText,
      groupId: appointments.groupId,
      guestNumber: appointments.guestNumber,
      priceArs: appointments.priceArs,
      depositArs: appointments.depositArs,
      holdExpiresAt: appointments.holdExpiresAt,
      cancelledAt: appointments.cancelledAt,
      customerId: customers.id,
      customerName: customers.name,
      customerPhone: customers.phone,
      customerEmail: customers.email,
      barberId: barbers.id,
      barberName: barbers.name,
      barberPhone: barbers.phone,
      barberEmail: barbers.email,
      serviceId: appointments.serviceId,
      serviceName: services.name,
      durationMin: services.durationMin,
    })
    .from(appointments)
    .innerJoin(customers, eq(customers.id, appointments.customerId))
    .innerJoin(barbers, eq(barbers.id, appointments.barberId))
    .innerJoin(services, eq(services.id, appointments.serviceId))
    .where(
      "id" in where ? eq(appointments.id, where.id) : eq(appointments.manageTokenHash, hashToken(where.token)),
    )
    .limit(1);
  if (!row) return null;
  // El pago del grupo está atado al turno del titular.
  const leadId = row.groupId && row.guestNumber > 0 ? await getLeadId(row.groupId) : row.id;
  return { ...row, leadId: leadId ?? row.id };
}

async function getLeadId(groupId: string) {
  const [lead] = await db
    .select({ id: appointments.id })
    .from(appointments)
    .where(and(eq(appointments.groupId, groupId), eq(appointments.guestNumber, 0)));
  return lead?.id;
}

export type AppointmentDetails = NonNullable<Awaited<ReturnType<typeof getAppointmentDetails>>>;

/** Última preferencia de MP de la seña (para retomar el pago desde el link). */
export async function getLatestDepositPreference(appointmentId: string) {
  const [row] = await db
    .select({ preferenceId: payments.mpPreferenceId, status: payments.status })
    .from(payments)
    .where(eq(payments.appointmentId, appointmentId))
    .orderBy(desc(payments.createdAt))
    .limit(1);
  return row ?? null;
}
