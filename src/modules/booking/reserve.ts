import "server-only";
import { randomUUID } from "node:crypto";
import { and, eq, inArray, isNull } from "drizzle-orm";
import { db, type Tx } from "@/lib/db";
import { appointments, payments } from "@/lib/db/schema";
import { getSettings } from "@/lib/settings";
import { canTransition } from "@/modules/appointments/status";
import { canRedeemFree, getLoyaltyProgram, rewardLabel } from "@/modules/loyalty";
import type { CustomerSession } from "@/modules/otp";
import { availablePaymentMethods, createPreference, createTransferPayment, resolvePaymentMethod, type PaymentMethod } from "@/modules/payments";
import { getAppointmentDetails } from "./details";
import { groupFilter } from "./group";
import { planParty } from "./party";
import { canPayInFull, quote, quoteParty, type PaymentMode } from "./pricing";
import { notifyCancelled, notifyConfirmed } from "./notify";
import { expireStaleHolds, getAvailability, getBookingCatalog, hasActiveRewardAppointment, type BookingService } from "./queries";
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

/** Intentos si otra persona ocupa un horario justo mientras se reserva (con varios barberos puede haber lugar igual). */
const MAX_ATTEMPTS = 3;

const SLOT_TAKEN = { ok: false, error: "Ese horario se acaba de ocupar. Elegí otro.", code: "slot_taken" } as const;

/**
 * Reserva un turno, o varios seguidos si viene acompañado. La disponibilidad se recalcula en el
 * servidor y los inserts van en una transacción que primero libera los bloqueos vencidos; si dos
 * personas toman el mismo horario a la vez, la restricción de exclusión de Postgres deja pasar a
 * una sola. El grupo entra completo o no entra.
 */
export async function createBooking(
  customer: CustomerSession,
  input: {
    serviceId: string;
    barberId: string | null;
    /** Horario de cada persona, tal como los vio el cliente. El primero es el del titular. */
    startsAt: Date[];
    useReward: boolean;
    paymentMode: PaymentMode;
    paymentMethod?: PaymentMethod;
  },
): Promise<BookingResult> {
  if (!customer.name) return { ok: false, error: "Contanos tu nombre para seguir.", code: "needs_name" };
  const settings = await getSettings();
  const people = input.startsAt.length;
  if (people > settings.booking_max_companions + 1) return { ok: false, error: "Son demasiadas personas para una sola reserva." };

  const catalog = await getBookingCatalog();
  const service = catalog.services.find((s) => s.id === input.serviceId);
  if (!service) return { ok: false, error: "Ese servicio ya no está disponible." };

  // Beneficio de la tarjeta (Ajustes): corte gratis sin seña, % de descuento o un regalo. Solo para el titular.
  const program = await getLoyaltyProgram();
  if (input.useReward) {
    const allowed =
      service.countsForLoyalty &&
      (await canRedeemFree(customer.customerId)) &&
      !(await hasActiveRewardAppointment(customer.customerId));
    if (!allowed) {
      return {
        ok: false,
        error: `No tenés el beneficio (${rewardLabel(program)}) disponible para este servicio.`,
        code: "free_unavailable",
      };
    }
  }
  const isFree = input.useReward && program.reward === "corte_gratis";
  const discountPercent = input.useReward && program.reward === "descuento" ? program.discountPercent : 0;
  const rewardText = input.useReward && program.reward === "regalo" ? rewardLabel(program) : null;

  // Precio → descuento del beneficio → seña (% del precio con descuento) o el total, si lo eligió.
  const party = quoteParty(service, { isFree, discountPercent, people, mode: "sena" });
  const payInFull = input.paymentMode === "total" && canPayInFull(party, settings.booking_allow_full_payment);
  const mode: PaymentMode = payInFull ? "total" : "sena";
  const own = quote(service, { isFree, discountPercent, mode });
  const guest = quote(service, { isFree: false, discountPercent: 0, mode });
  const { chargeArs, totalArs } = quoteParty(service, { isFree, discountPercent, people, mode });
  const needsDeposit = chargeArs > 0;
  const method = resolvePaymentMethod(availablePaymentMethods(settings), input.paymentMethod);
  const holdMinutes = method === "transferencia" ? settings.transfer_hold_minutes : settings.booking_hold_minutes;
  const holdExpiresAt = needsDeposit ? new Date(Date.now() + holdMinutes * 60_000) : null;

  const ids = input.startsAt.map(() => randomUUID());
  const groupId = people > 1 ? randomUUID() : null;
  let booked = false;

  for (let attempt = 0; attempt < MAX_ATTEMPTS && !booked; attempt++) {
    const turns = await planTurns(service, input.barberId, input.startsAt);
    if (!turns) return SLOT_TAKEN;
    try {
      await db.transaction(async (tx) => {
        for (const barberId of [...new Set(turns.map((t) => t.barberId))].sort()) await expireStaleHolds(tx, barberId);
        await releaseAbandonedHolds(tx, customer.customerId);
        await tx.insert(appointments).values(
          turns.map((turn, i) => ({
            id: ids[i],
            customerId: customer.customerId,
            barberId: turn.barberId,
            serviceId: service.id,
            startsAt: new Date(turn.startsAt),
            endsAt: new Date(turn.startsAt + service.durationMin * 60_000),
            status: needsDeposit ? ("pendiente_pago" as const) : ("confirmado" as const),
            isFree: i === 0 && isFree,
            discountPercent: i === 0 ? discountPercent : 0,
            rewardText: i === 0 ? rewardText : null,
            groupId,
            guestNumber: i,
            priceArs: service.priceArs,
            depositArs: i === 0 ? own.chargeArs : guest.chargeArs,
            holdExpiresAt,
            manageTokenHash: hashToken(manageToken(ids[i])),
          })),
        );
      });
      booked = true;
    } catch (error) {
      if (isOverlapError(error)) continue;
      if (
        isUniqueError(error, "appointments_one_active_free_per_customer") ||
        isUniqueError(error, "appointments_one_active_discount_per_customer") ||
        isUniqueError(error, "appointments_one_active_gift_per_customer")
      ) {
        return { ok: false, error: "Ya tenés un turno reservado con tu beneficio.", code: "free_unavailable" };
      }
      throw error;
    }
  }
  if (!booked) return SLOT_TAKEN;

  const id = ids[0];
  const back = manageUrl(id);
  if (!needsDeposit) {
    await notifyConfirmed(id);
    return { ok: true, redirectTo: back, external: false };
  }

  try {
    if (method === "transferencia") {
      await createTransferPayment({ kind: "sena", appointmentId: id, amountArs: chargeArs });
      return { ok: true, redirectTo: back, external: false };
    }
    const forPeople = people > 1 ? ` · ${people} personas` : "";
    const pref = await createPreference({
      kind: "sena",
      appointmentId: id,
      items: [
        {
          id: service.id,
          title: `${chargeArs === totalArs ? `${service.name} (pago completo)` : `Seña · ${service.name}`}${forPeople}`,
          quantity: 1,
          unitPriceArs: chargeArs,
        },
      ],
      expiresAt: holdExpiresAt!,
      backUrls: { success: `${back}?pago=ok`, pending: `${back}?pago=ok`, failure: `${back}?pago=error` },
      payer: { name: customer.name },
    });
    return { ok: true, redirectTo: pref.initPoint, external: true };
  } catch (error) {
    console.error("[booking] no se pudo crear el pago", error);
    await db
      .update(appointments)
      .set({ status: "vencido", holdExpiresAt: null })
      .where(and(inArray(appointments.id, ids), eq(appointments.status, "pendiente_pago")));
    return {
      ok: false,
      error: method === "transferencia" ? "No pudimos armar el pago. Probá de nuevo en un momento." : "No pudimos abrir Mercado Pago. Probá de nuevo en un momento.",
      code: "payment_error",
    };
  }
}

/** Reparte el grupo con la disponibilidad de ahora. null si algo cambió respecto de lo que vio el cliente. */
async function planTurns(service: BookingService, barberId: string | null, startsAt: Date[]) {
  const [day] = await getAvailability({ service, barberId, from: toLocalDate(startsAt[0]), days: 1 });
  if (!day) return null;
  const slots = day.slots.map((s) => ({ startsAt: s.startsAt.getTime(), barberIds: s.barberIds }));
  const turns = planParty(slots, startsAt[0].getTime(), startsAt.length, service.durationMin);
  return turns?.every((t, i) => t.startsAt === startsAt[i].getTime()) ? turns : null;
}

/**
 * Una sola reserva sin pagar por cliente: si arrancó otra y la dejó, se libera. Las que ya
 * avisaron la transferencia no se tocan: esa plata puede estar en camino.
 */
async function releaseAbandonedHolds(tx: Tx, customerId: string) {
  const rows = await tx
    .select({ id: appointments.id, groupId: appointments.groupId })
    .from(appointments)
    .innerJoin(payments, eq(payments.appointmentId, appointments.id))
    .where(
      and(
        eq(appointments.customerId, customerId),
        eq(appointments.status, "pendiente_pago"),
        eq(payments.status, "pending"),
        isNull(payments.reportedAt),
      ),
    );
  for (const row of rows) {
    await tx
      .update(appointments)
      .set({ status: "vencido", holdExpiresAt: null })
      .where(and(groupFilter(row), eq(appointments.status, "pendiente_pago")));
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

  // Sin pagar se suelta la reserva entera (el pago es uno solo); ya confirmado, solo este turno.
  const which = a.status === "pendiente_pago" ? groupFilter(a) : eq(appointments.id, a.id);
  const [updated] = await db
    .update(appointments)
    .set({ status: "cancelado", cancelledAt: new Date(), cancelledBy: "cliente", holdExpiresAt: null })
    .where(and(which, eq(appointments.status, a.status)))
    .returning({ id: appointments.id });
  if (!updated) return { ok: false, error: "El turno cambió mientras tanto. Recargá la página." };

  // Si todavía no había pagado la seña, nadie se enteró del turno: no hace falta avisar.
  if (a.status === "confirmado") await notifyCancelled(a.id);
  return { ok: true };
}

