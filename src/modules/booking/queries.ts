import "server-only";
import { and, asc, eq, gt, gte, inArray, isNotNull, isNull, lt, lte, ne, or, sql } from "drizzle-orm";
import { db, type Tx } from "@/lib/db";
import {
  BLOCKING_STATUSES,
  appointments,
  barberServices,
  barbers,
  scheduleExceptions,
  schedules,
  services,
} from "@/lib/db/schema";
import { getSettings } from "@/lib/settings";
import { computeSlots, type Slot } from "./availability";
import { addDays, localDateTimeToDate, todayLocal, type LocalDate } from "./time";

export type BookingService = {
  id: string;
  name: string;
  description: string | null;
  durationMin: number;
  priceArs: number;
  depositPercent: number;
  countsForLoyalty: boolean;
  barberIds: string[];
};
export type BookingBarber = { id: string; name: string; photoUrl: string | null };

/** Servicios activos que hace al menos un barbero activo, y los barberos activos. */
export async function getBookingCatalog(): Promise<{ services: BookingService[]; barbers: BookingBarber[] }> {
  const [serviceRows, barberRows, links] = await Promise.all([
    db.select().from(services).where(eq(services.active, true)).orderBy(asc(services.sortOrder), asc(services.name)),
    db
      .select({ id: barbers.id, name: barbers.name, photoUrl: barbers.photoUrl })
      .from(barbers)
      .where(eq(barbers.active, true))
      .orderBy(asc(barbers.sortOrder), asc(barbers.name)),
    db.select().from(barberServices),
  ]);
  const active = new Set(barberRows.map((b) => b.id));
  const list = serviceRows
    .map((s) => ({
      id: s.id,
      name: s.name,
      description: s.description,
      durationMin: s.durationMin,
      priceArs: s.priceArs,
      depositPercent: s.depositPercent,
      countsForLoyalty: s.countsForLoyalty,
      barberIds: barberRows.filter((b) => links.some((l) => l.serviceId === s.id && l.barberId === b.id)).map((b) => b.id),
    }))
    .filter((s) => s.barberIds.some((id) => active.has(id)));
  return { services: list, barbers: barberRows };
}

/**
 * Pasa a `vencido` los turnos cuya seña no se pagó a tiempo. Se llama antes de reservar
 * (para liberar la restricción de exclusión) y al leer la disponibilidad; también lo puede
 * llamar la agenda. Así no depende de un cron (en Vercel Hobby corren una vez por día).
 */
export async function expireStaleHolds(executor: Tx | typeof db = db, barberId?: string) {
  await executor
    .update(appointments)
    .set({ status: "vencido", holdExpiresAt: null })
    .where(
      and(
        eq(appointments.status, "pendiente_pago"),
        lt(appointments.holdExpiresAt, new Date()),
        barberId ? eq(appointments.barberId, barberId) : undefined,
      ),
    );
}

/** ¿Tiene un turno activo que usa el beneficio de la tarjeta (gratis o descuento)? Solo puede haber uno. */
export async function hasActiveRewardAppointment(customerId: string) {
  const now = new Date();
  const [row] = await db
    .select({ id: appointments.id })
    .from(appointments)
    .where(
      and(
        eq(appointments.customerId, customerId),
        or(eq(appointments.isFree, true), gt(appointments.discountPercent, 0), isNotNull(appointments.rewardText)),
        or(
          inArray(appointments.status, ["confirmado", "en_curso"]),
          and(eq(appointments.status, "pendiente_pago"), gt(appointments.holdExpiresAt, now)),
        ),
      ),
    )
    .limit(1);
  return Boolean(row);
}

export type DayAvailability = { date: LocalDate; slots: Slot[] };

/**
 * Horarios libres de un servicio entre `from` y `from + days`. `barberId` null = cualquiera
 * de los barberos que hacen el servicio ("primero disponible").
 */
export async function getAvailability({
  service,
  barberId,
  from,
  days,
  excludeAppointmentId,
  minNoticeMinutes,
}: {
  service: Pick<BookingService, "durationMin" | "barberIds">;
  barberId: string | null;
  from: LocalDate;
  days: number;
  /** Al reprogramar, el turno propio no cuenta como ocupado. */
  excludeAppointmentId?: string;
  /** Pisa la anticipación mínima de los ajustes (el panel puede mover un turno a cualquier hora futura). */
  minNoticeMinutes?: number;
}): Promise<DayAvailability[]> {
  const settings = await getSettings();
  const today = todayLocal();
  const lastDay = addDays(today, settings.booking_window_days - 1);
  const start = from < today ? today : from;
  const end = [addDays(start, days - 1), lastDay].sort()[0];
  if (start > end) return [];

  const barberIds = barberId ? service.barberIds.filter((id) => id === barberId) : service.barberIds;
  if (barberIds.length === 0) return [];

  const rangeStart = localDateTimeToDate(start, "00:00");
  const rangeEnd = localDateTimeToDate(addDays(end, 1), "00:00");
  const now = new Date();

  const [scheduleRows, exceptionRows, busy] = await Promise.all([
    db.select().from(schedules).where(inArray(schedules.barberId, barberIds)),
    db
      .select()
      .from(scheduleExceptions)
      .where(
        and(
          gte(scheduleExceptions.date, start),
          lte(scheduleExceptions.date, end),
          or(isNull(scheduleExceptions.barberId), inArray(scheduleExceptions.barberId, barberIds)),
        ),
      ),
    db
      .select({ barberId: appointments.barberId, startsAt: appointments.startsAt, endsAt: appointments.endsAt })
      .from(appointments)
      .where(
        and(
          inArray(appointments.barberId, barberIds),
          inArray(appointments.status, [...BLOCKING_STATUSES]),
          excludeAppointmentId ? ne(appointments.id, excludeAppointmentId) : undefined,
          lt(appointments.startsAt, rangeEnd),
          gt(appointments.endsAt, rangeStart),
          // Un pendiente_pago con el bloqueo vencido ya no ocupa el horario.
          or(
            sql`${appointments.status} <> 'pendiente_pago'`,
            isNull(appointments.holdExpiresAt),
            gt(appointments.holdExpiresAt, now),
          ),
        ),
      ),
  ]);

  const notBefore = new Date(now.getTime() + (minNoticeMinutes ?? settings.booking_min_notice_minutes) * 60_000);
  const result: DayAvailability[] = [];
  for (let date = start; date <= end; date = addDays(date, 1)) {
    result.push({
      date,
      slots: computeSlots({
        date,
        barberIds,
        durationMin: service.durationMin,
        stepMin: settings.booking_slot_step_minutes,
        notBefore,
        schedules: scheduleRows,
        exceptions: exceptionRows,
        busy,
      }),
    });
  }
  return result;
}
