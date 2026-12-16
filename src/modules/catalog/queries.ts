import "server-only";
import { asc, desc, eq, gte } from "drizzle-orm";
import { db } from "@/lib/db";
import { barberServices, barbers, scheduleExceptions, schedules, services } from "@/lib/db/schema";

export async function listServices() {
  return db.select().from(services).orderBy(desc(services.active), asc(services.sortOrder), asc(services.name));
}

export type ServiceRow = Awaited<ReturnType<typeof listServices>>[number];

export async function listBarbers() {
  const [rows, links] = await Promise.all([
    db.select().from(barbers).orderBy(desc(barbers.active), asc(barbers.sortOrder), asc(barbers.createdAt)),
    db.select().from(barberServices),
  ]);
  return rows.map((b) => ({
    ...b,
    serviceIds: links.filter((l) => l.barberId === b.id).map((l) => l.serviceId),
  }));
}

export type BarberRow = Awaited<ReturnType<typeof listBarbers>>[number];

/** Franjas semanales de un barbero, con la hora recortada a HH:MM. */
export async function listSchedules(barberId: string) {
  const rows = await db
    .select()
    .from(schedules)
    .where(eq(schedules.barberId, barberId))
    .orderBy(asc(schedules.weekday), asc(schedules.startTime));
  return rows.map((r) => ({ weekday: r.weekday, startTime: r.startTime.slice(0, 5), endTime: r.endTime.slice(0, 5) }));
}

/** Bloqueos y aperturas desde hoy (fecha del negocio) en adelante. */
export async function listUpcomingExceptions(fromYmd: string) {
  return db
    .select({
      id: scheduleExceptions.id,
      date: scheduleExceptions.date,
      kind: scheduleExceptions.kind,
      startTime: scheduleExceptions.startTime,
      endTime: scheduleExceptions.endTime,
      reason: scheduleExceptions.reason,
      barberId: scheduleExceptions.barberId,
      barberName: barbers.name,
    })
    .from(scheduleExceptions)
    .leftJoin(barbers, eq(barbers.id, scheduleExceptions.barberId))
    .where(gte(scheduleExceptions.date, fromYmd))
    .orderBy(asc(scheduleExceptions.date), asc(scheduleExceptions.startTime));
}

export type ExceptionRow = Awaited<ReturnType<typeof listUpcomingExceptions>>[number];

export async function countActiveBarbers() {
  const rows = await db.select({ id: barbers.id }).from(barbers).where(eq(barbers.active, true));
  return rows.length;
}

