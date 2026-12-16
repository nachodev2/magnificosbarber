import "server-only";
import { randomUUID } from "node:crypto";
import { and, eq, ne } from "drizzle-orm";
import { db } from "@/lib/db";
import { appointments } from "@/lib/db/schema";
import { getSettings } from "@/lib/settings";
import { canTransition } from "@/modules/appointments/status";
import { canRedeemFree, getLoyaltyProgram, rewardLabel } from "@/modules/loyalty";
import type { CustomerSession } from "@/modules/otp";
import { createPreference } from "@/modules/payments";
import { getAppointmentDetails } from "./details";
import { canPayInFull, quote, type PaymentMode } from "./pricing";
import { notifyCancelled, notifyConfirmed } from "./notify";
import { expireStaleHolds, getAvailability, getBookingCatalog, hasActiveRewardAppointment } from "./queries";
import { toLocalDate } from "./time";
import { canCancel, hasPaidDeposit } from "./rules";
import { hashToken, manageToken, manageUrl } from "./token";

export type BookingResult =
  | { ok: true; redirectTo: string; external: boolean }
  | { ok: false; error: string; code?: "slot_taken" | "needs_name" | "free_unavailable" | "payment_error" };

/** Código de Postgres de la restricción de exclusión (el horario ya se ocupó). */
function isOverlapError(error: unknown): boolean {
  const e = error as { code?: string; cause?: { code?: string } } | null;
  return e?.code === "23P01" || e?.cause?.code === "23P01";
}
function isUniqueError(error: unknown, constraint: string): boolean {
  const e = error as { code?: string; constraint?: string; cause?: { code?: string; constraint?: string } } | null;
  const pg = e?.cause?.code ? e.cause : e;
  return pg?.code === "23505" && pg?.constraint === constraint;
}

/**
 * Reserva un turno. La disponibilidad se recalcula en el servidor y el insert va en una
 * transacción que primero libera los bloqueos vencidos del barbero; si dos personas toman
 * el mismo horario a la vez, la restricción de exclusión de Postgres deja pasar a una sola.
 */
export async function createBooking(
  customer: CustomerSession,
  input: { serviceId: string; barberId: string | null; startsAt: Date; useReward: boolean; paymentMode: PaymentMode },
): Promise<BookingResult> {
  if (!customer.name) return { ok: false, error: "Contanos tu nombre para seguir.", code: "needs_name" };

  const catalog = await getBookingCatalog();
  const service = catalog.services.find((s) => s.id === input.serviceId);
  if (!service) return { ok: false, error: "Ese servicio ya no está disponible." };

  const date = toLocalDate(input.startsAt);
  const [day] = await getAvailability({ service, barberId: input.barberId, from: date, days: 1 });
  const slot = day?.slots.find((s) => s.startsAt.getTime() === input.startsAt.getTime());
  if (!slot) {
    return { ok: false, error: "Ese horario se acaba de ocupar. Elegí otro.", code: "slot_taken" };
  }

  // Beneficio de la tarjeta: según Ajustes es el corte gratis (sin seña) o un % de descuento (con seña).
  const program = await getLoyaltyProgram();
  if (input.useReward) {
    const allowed =
      service.countsForLoyalty &&
      (await canRedeemFree(customer.customerId)) &&
      !(await hasActiveRewardAppointment(customer.customerId));
    if (!allowed) {
      return {
        ok: false,
        error: `No tenés el ${rewardLabel(program)} disponible para este servicio.`,
        code: "free_unavailable",
      };
    }
  }
  const isFree = input.useReward && program.reward === "corte_gratis";
  const discountPercent = input.useReward && program.reward === "descuento" ? program.discountPercent : 0;
  const settings = await getSettings();
  // Precio → descuento del beneficio → seña (% del precio con descuento) o el total, si lo eligió.
  const base = quote(service, { isFree, discountPercent, mode: "sena" });
  const payInFull = input.paymentMode === "total" && canPayInFull(base, settings.booking_allow_full_payment);
  const { chargeArs: depositArs, totalArs } = quote(service, { isFree, discountPercent, mode: payInFull ? "total" : "sena" });
  const needsDeposit = depositArs > 0;
  const id = randomUUID();

  // "Primero disponible": se prueba cada barbero libre en ese horario, en el orden del local.
  const candidates = catalog.barbers.map((b) => b.id).filter((bid) => slot.barberIds.includes(bid));
  let barberId: string | null = null;

  for (const candidate of candidates) {
    try {
      await db.transaction(async (tx) => {
        await expireStaleHolds(tx, candidate);
        // Un solo turno sin pagar por cliente: si arrancó otra reserva y la dejó, se libera.
        await tx
          .update(appointments)
          .set({ status: "vencido", holdExpiresAt: null })
          .where(
            and(
              eq(appointments.customerId, customer.customerId),
              eq(appointments.status, "pendiente_pago"),
              ne(appointments.id, id),
            ),
          );
        await tx.insert(appointments).values({
          id,
          customerId: customer.customerId,
          barberId: candidate,
          serviceId: service.id,
          startsAt: slot.startsAt,
          endsAt: slot.endsAt,
          status: needsDeposit ? "pendiente_pago" : "confirmado",
          isFree,
          discountPercent,
          priceArs: service.priceArs,
          depositArs,
          holdExpiresAt: needsDeposit ? new Date(Date.now() + settings.booking_hold_minutes * 60_000) : null,
          manageTokenHash: hashToken(manageToken(id)),
        });
      });
      barberId = candidate;
      break;
    } catch (error) {
      if (isOverlapError(error)) continue;
      if (
        isUniqueError(error, "appointments_one_active_free_per_customer") ||
        isUniqueError(error, "appointments_one_active_discount_per_customer")
      ) {
        return { ok: false, error: "Ya tenés un turno reservado con tu beneficio.", code: "free_unavailable" };
      }
      throw error;
    }
  }

  if (!barberId) {
    return { ok: false, error: "Ese horario se acaba de ocupar. Elegí otro.", code: "slot_taken" };
  }

  if (!needsDeposit) {
    await notifyConfirmed(id);
    return { ok: true, redirectTo: manageUrl(id), external: false };
  }

  try {
    const [row] = await db
      .select({ holdExpiresAt: appointments.holdExpiresAt })
      .from(appointments)
      .where(eq(appointments.id, id));
    const back = manageUrl(id);
    const pref = await createPreference({
      kind: "sena",
      appointmentId: id,
      items: [
        {
          id: service.id,
          title: depositArs === totalArs ? `${service.name} (pago completo)` : `Seña · ${service.name}`,
          quantity: 1,
          unitPriceArs: depositArs,
        },
      ],
      expiresAt: row.holdExpiresAt!,
      backUrls: { success: `${back}?pago=ok`, pending: `${back}?pago=ok`, failure: `${back}?pago=error` },
      payer: { name: customer.name },
    });
    return { ok: true, redirectTo: pref.initPoint, external: true };
  } catch (error) {
    console.error("[booking] no se pudo crear la preferencia de MP", error);
    await db
      .update(appointments)
      .set({ status: "vencido", holdExpiresAt: null })
      .where(and(eq(appointments.id, id), eq(appointments.status, "pendiente_pago")));
    return {
      ok: false,
      error: "No pudimos abrir Mercado Pago. Probá de nuevo en un momento.",
      code: "payment_error",
    };
  }
}

/**
 * El cliente cancela desde su link. Solo turnos sin seña pagada (ver rules.ts): un turno
 * señado se reprograma. Un turno gratis cancelado no gasta los sellos: el canje se registra
 * recién al finalizar.
 */
export async function cancelByToken(token: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const a = await getAppointmentDetails({ token });
  if (!a) return { ok: false, error: "No encontramos ese turno." };
  if (hasPaidDeposit(a)) {
    return { ok: false, error: "Los turnos con seña no se cancelan: podés reprogramarlo para otro día." };
  }
  if (!canCancel(a) || !canTransition(a.status, "cancelado")) {
    return { ok: false, error: "Este turno ya no se puede cancelar." };
  }

  const [updated] = await db
    .update(appointments)
    .set({ status: "cancelado", cancelledAt: new Date(), cancelledBy: "cliente", holdExpiresAt: null })
    .where(and(eq(appointments.id, a.id), eq(appointments.status, a.status)))
    .returning({ id: appointments.id });
  if (!updated) return { ok: false, error: "El turno cambió mientras tanto. Recargá la página." };

  // Si todavía no había pagado la seña, nadie se enteró del turno: no hace falta avisar.
  if (a.status === "confirmado") await notifyCancelled(a.id);
  return { ok: true };
}

