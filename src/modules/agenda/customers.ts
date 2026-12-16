import "server-only";
import { and, count, desc, eq, ilike, max, or, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { appointments, barbers, customers, services } from "@/lib/db/schema";
import { normalizeArPhone } from "@/lib/phone";
import { getLoyaltyBalances } from "@/modules/loyalty";

const PAGE_SIZE = 50;

/** Listado de clientes con búsqueda por nombre o teléfono, sellos y última visita. */
export async function searchCustomers(query: string) {
  const q = query.trim();
  const digits = q.replace(/\D/g, "");
  const phone = normalizeArPhone(q);
  const filter = q
    ? or(
        ilike(customers.name, `%${q.replace(/[%_\\]/g, "\\$&")}%`),
        digits.length >= 3 ? ilike(customers.phone, `%${digits.slice(-10)}%`) : undefined,
        phone ? eq(customers.phone, phone) : undefined,
      )
    : undefined;

  const lastVisit = max(sql`CASE WHEN ${appointments.status} = 'finalizado' THEN ${appointments.startsAt} END`).mapWith(
    (v: string | Date | null) => (v ? new Date(v) : null),
  );

  const rows = await db
    .select({
      id: customers.id,
      name: customers.name,
      phone: customers.phone,
      createdAt: customers.createdAt,
      finishedCount: count(sql`CASE WHEN ${appointments.status} = 'finalizado' THEN 1 END`),
      lastVisit,
    })
    .from(customers)
    .leftJoin(appointments, eq(appointments.customerId, customers.id))
    .where(filter)
    .groupBy(customers.id)
    .orderBy(sql`${lastVisit} DESC NULLS LAST`, desc(customers.createdAt))
    .limit(PAGE_SIZE + 1);

  const balances = await getLoyaltyBalances(rows.map((r) => r.id));
  return {
    customers: rows.slice(0, PAGE_SIZE).map((r) => ({ ...r, balance: balances.get(r.id) ?? 0 })),
    hasMore: rows.length > PAGE_SIZE,
  };
}

export type CustomerListItem = Awaited<ReturnType<typeof searchCustomers>>["customers"][number];

export async function getCustomer(id: string) {
  const [row] = await db.select().from(customers).where(eq(customers.id, id));
  return row ?? null;
}

/** Turnos del cliente, del más nuevo al más viejo (sin los que vencieron sin seña). */
export async function listCustomerAppointments(customerId: string, limit = 30) {
  return db
    .select({
      id: appointments.id,
      startsAt: appointments.startsAt,
      status: appointments.status,
      isFree: appointments.isFree,
      startedAt: appointments.startedAt,
      finishedAt: appointments.finishedAt,
      serviceName: services.name,
      barberName: barbers.name,
    })
    .from(appointments)
    .innerJoin(services, eq(services.id, appointments.serviceId))
    .innerJoin(barbers, eq(barbers.id, appointments.barberId))
    .where(and(eq(appointments.customerId, customerId), sql`${appointments.status} <> 'vencido'`))
    .orderBy(desc(appointments.startsAt))
    .limit(limit);
}
