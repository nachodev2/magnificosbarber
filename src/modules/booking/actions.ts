"use server";

import { z } from "zod";
import { getCustomerSession } from "@/modules/otp";
import { getAvailability, getBookingCatalog } from "./queries";
import { cancelByToken, createBooking, type BookingResult } from "./reserve";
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
  free: z.boolean(),
});

export async function createBookingAction(input: z.input<typeof bookingSchema>): Promise<BookingResult> {
  const parsed = bookingSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Revisá los datos del turno." };
  const customer = await getCustomerSession();
  if (!customer) return { ok: false, error: "Verificá tu teléfono para seguir." };
  try {
    return await createBooking(customer, { ...parsed.data, startsAt: new Date(parsed.data.startsAt) });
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
