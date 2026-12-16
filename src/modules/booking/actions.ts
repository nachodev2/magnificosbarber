"use server";

import { z } from "zod";
import { getCustomerSession } from "@/modules/otp";
import { getAvailability, getBookingCatalog } from "./queries";
import { getAppointmentDetails } from "./details";
import { cancelByToken, createBooking, type BookingResult } from "./reserve";
import { getRescheduleAvailability, rescheduleAppointment } from "./reschedule";
import { isLocalDate } from "./time";

const localDate = z.string().refine(isLocalDate, "Fecha inválida");

const availabilitySchema = z.object({
  serviceId: z.uuid(),
  barberId: z.uuid().nullable(),
  from: localDate,
  days: z.number().int().min(1).max(31),
});

export type SlotDTO = { startsAt: string; barberIds: string[] };
export type DayDTO = { date: string; slots: SlotDTO[] };

/** Horarios libres para el selector. Es solo una vista: la reserva vuelve a validar todo. */
export async function getAvailabilityAction(input: z.input<typeof availabilitySchema>): Promise<DayDTO[]> {
  const parsed = availabilitySchema.safeParse(input);
  if (!parsed.success) return [];
  const { services } = await getBookingCatalog();
  const service = services.find((s) => s.id === parsed.data.serviceId);
  if (!service) return [];
  const days = await getAvailability({ service, ...parsed.data });
  return days.map((d) => ({
    date: d.date,
    slots: d.slots.map((s) => ({ startsAt: s.startsAt.toISOString(), barberIds: s.barberIds })),
  }));
}

const bookingSchema = z.object({
  serviceId: z.uuid(),
  barberId: z.uuid().nullable(),
  startsAt: z.iso.datetime(),
  useReward: z.boolean(),
  paymentMode: z.enum(["sena", "total"]).default("sena"),
  /** El cliente aceptó las condiciones del cartel (seña o beneficio). */
  termsAccepted: z.literal(true, { error: "Aceptá las condiciones para seguir." }),
});

export async function createBookingAction(input: z.input<typeof bookingSchema>): Promise<BookingResult> {
  const parsed = bookingSchema.safeParse(input);
  if (!parsed.success) {
    const terms = parsed.error.issues.find((i) => i.path[0] === "termsAccepted");
    return { ok: false, error: terms ? terms.message : "Revisá los datos del turno." };
  }
  const customer = await getCustomerSession();
  if (!customer) return { ok: false, error: "Verificá tu teléfono para seguir." };
  try {
    const { serviceId, barberId, startsAt, useReward, paymentMode } = parsed.data;
    return await createBooking(customer, { serviceId, barberId, useReward, paymentMode, startsAt: new Date(startsAt) });
  } catch (error) {
    console.error("[booking] error reservando", error);
    return { ok: false, error: "Algo falló al reservar. Probá de nuevo." };
  }
}

const cancelSchema = z.object({ token: z.string().min(20).max(100) });

export async function cancelBookingAction(input: z.input<typeof cancelSchema>) {
  const parsed = cancelSchema.safeParse(input);
  if (!parsed.success) return { ok: false as const, error: "Link inválido." };
  return cancelByToken(parsed.data.token);
}

const tokenSchema = z.string().min(20).max(100);

const rescheduleOptionsSchema = z.object({ token: tokenSchema, from: localDate, days: z.number().int().min(1).max(31) });

/** Horarios a los que el cliente puede mover su turno (mismo barbero y duración). */
export async function getRescheduleOptionsAction(input: z.input<typeof rescheduleOptionsSchema>): Promise<DayDTO[]> {
  const parsed = rescheduleOptionsSchema.safeParse(input);
  if (!parsed.success) return [];
  const a = await getAppointmentDetails({ token: parsed.data.token });
  if (!a) return [];
  const days = await getRescheduleAvailability(a, { from: parsed.data.from, days: parsed.data.days, actor: "cliente" });
  return days.map((d) => ({
    date: d.date,
    slots: d.slots.map((s) => ({ startsAt: s.startsAt.toISOString(), barberIds: s.barberIds })),
  }));
}

const rescheduleSchema = z.object({ token: tokenSchema, startsAt: z.iso.datetime() });

export async function rescheduleByTokenAction(input: z.input<typeof rescheduleSchema>) {
  const parsed = rescheduleSchema.safeParse(input);
  if (!parsed.success) return { ok: false as const, error: "Revisá el horario elegido." };
  try {
    const res = await rescheduleAppointment({ token: parsed.data.token }, new Date(parsed.data.startsAt), { kind: "cliente" });
    return res.ok ? { ok: true as const } : { ok: false as const, error: res.error, code: res.code };
  } catch (error) {
    console.error("[booking] error reprogramando", error);
    return { ok: false as const, error: "Algo falló al reprogramar. Probá de nuevo." };
  }
}
