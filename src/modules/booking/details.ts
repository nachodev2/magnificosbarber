import "server-only";
import { desc, eq } from "drizzle-orm";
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
  return row ?? null;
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
