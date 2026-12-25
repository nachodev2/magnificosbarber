import "server-only";
import { eq, sql } from "drizzle-orm";
import { z } from "zod";
import { db, type Tx } from "@/lib/db";
import { appointments, customers, loyaltyEntries, services } from "@/lib/db/schema";
import { getLoyaltyBalance } from "./queries";
import { getLoyaltyProgram } from "./program";
import { freeCutDebit } from "./rules";
import type { LoyaltyEntryKind } from "./types";

/**
 * Escrituras de la tarjeta. Las llama el panel (módulo agenda / clientes), nunca el cliente.
 * Ninguna valida la sesión: la Server Action que las llama empieza con requireAdmin()/requireStaff().
 *
 * Todas aceptan un `tx` opcional para correr dentro de la transacción que cambia el estado del turno.
 * Antes de calcular, bloquean la fila del cliente (FOR UPDATE) para que dos finalizaciones
 * simultáneas no lean el mismo saldo.
 */

async function inTx<T>(tx: Tx | undefined, fn: (tx: Tx) => Promise<T>): Promise<T> {
  return tx ? fn(tx) : db.transaction(fn);
}

async function lockCustomer(tx: Tx, customerId: string) {
  await tx.execute(sql`select 1 from ${customers} where ${customers.id} = ${customerId} for update`);
}

/** Inserta un movimiento atado a un turno. Si ya existía (mismo turno y tipo), no hace nada. */
async function insertAppointmentEntry(
  tx: Tx,
  values: { customerId: string; appointmentId: string; kind: LoyaltyEntryKind; delta: number },
) {
  const inserted = await tx
    .insert(loyaltyEntries)
    .values(values)
    .onConflictDoNothing()
    .returning({ id: loyaltyEntries.id });
  return inserted.length > 0;
}

async function loadAppointment(tx: Tx, appointmentId: string) {
  const [row] = await tx
    .select({
      id: appointments.id,
      customerId: appointments.customerId,
      status: appointments.status,
      isFree: appointments.isFree,
      discountPercent: appointments.discountPercent,
      rewardText: appointments.rewardText,
      guestNumber: appointments.guestNumber,
      countsForLoyalty: services.countsForLoyalty,
    })
    .from(appointments)
    .innerJoin(services, eq(services.id, appointments.serviceId))
    .where(eq(appointments.id, appointmentId))
    .limit(1);
  if (!row) throw new Error(`No existe el turno ${appointmentId}.`);
  return row;
}

/** El turno canjea el beneficio de la tarjeta (corte gratis, descuento o regalo). */
function usesReward(appt: { isFree: boolean; discountPercent: number; rewardText: string | null }) {
  return appt.isFree || appt.discountPercent > 0 || appt.rewardText !== null;
}

export type FinishedResult =
  | { kind: "corte" | "canje"; applied: boolean; balance: number }
  | { kind: null; applied: false; balance: number };

/**
 * Llamala en la misma transacción en la que el turno pasa a `finalizado`.
 * - Turno con beneficio (gratis o descuento): canjea los cortes del programa (ej. −7).
 * - Servicio que suma: +1 sello.
 * - Servicio que no suma: no hace nada.
 * Idempotente: finalizar dos veces no suma dos veces (`applied: false` la segunda).
 */
export async function recordFinishedAppointment(appointmentId: string, tx?: Tx): Promise<FinishedResult> {
  const id = z.uuid().parse(appointmentId);
  return inTx(tx, async (t) => {
    const appt = await loadAppointment(t, id);
    if (appt.status !== "finalizado") {
      throw new Error("El turno tiene que estar finalizado para sumar a la tarjeta.");
    }
    await lockCustomer(t, appt.customerId);

    if (usesReward(appt)) {
      const before = await getLoyaltyBalance(appt.customerId, t);
      const delta = freeCutDebit(before, (await getLoyaltyProgram()).cutsRequired);
      const applied =
        delta !== 0 &&
        (await insertAppointmentEntry(t, { customerId: appt.customerId, appointmentId: id, kind: "canje", delta }));
      return { kind: "canje", applied, balance: await getLoyaltyBalance(appt.customerId, t) };
    }

    // Los acompañantes no suman: son cortes de otra persona.
    if (appt.countsForLoyalty && appt.guestNumber === 0) {
      const applied = await insertAppointmentEntry(t, {
        customerId: appt.customerId,
        appointmentId: id,
        kind: "corte",
        delta: 1,
      });
      return { kind: "corte", applied, balance: await getLoyaltyBalance(appt.customerId, t) };
    }

    return { kind: null, applied: false, balance: await getLoyaltyBalance(appt.customerId, t) };
  });
}

/**
 * Llamala cuando el turno pasa a `ausente`. Si usaba el beneficio (gratis o descuento), el cliente
 * lo pierde y vuelve a juntar cortes (−cortes del programa; los sellos de más se mantienen). Devuelve `lostFree: true` para mandarle el mail.
 */
export async function recordNoShow(appointmentId: string, tx?: Tx): Promise<{ lostFree: boolean; balance: number }> {
  const id = z.uuid().parse(appointmentId);
  return inTx(tx, async (t) => {
    const appt = await loadAppointment(t, id);
    if (appt.status !== "ausente") {
      throw new Error("El turno tiene que estar marcado como ausente.");
    }
    if (!usesReward(appt)) return { lostFree: false, balance: await getLoyaltyBalance(appt.customerId, t) };

    await lockCustomer(t, appt.customerId);
    const before = await getLoyaltyBalance(appt.customerId, t);
    const delta = freeCutDebit(before, (await getLoyaltyProgram()).cutsRequired);
    const lostFree =
      delta !== 0 &&
      (await insertAppointmentEntry(t, {
        customerId: appt.customerId,
        appointmentId: id,
        kind: "perdida_ausencia",
        delta,
      }));
    return { lostFree, balance: await getLoyaltyBalance(appt.customerId, t) };
  });
}

const MAX_STAMPS = 99;

const adjustSchema = z.object({
  customerId: z.uuid(),
  delta: z
    .number()
    .int()
    .min(-MAX_STAMPS)
    .max(MAX_STAMPS)
    .refine((n) => n !== 0, "El ajuste no puede ser 0."),
  note: z.string().trim().max(200).optional(),
  authorId: z.string().min(1, "Falta quién hizo el ajuste."),
});

export class LoyaltyAdjustError extends Error {}

/**
 * Ajuste manual (ej. cargar los cortes de la tarjeta física o corregir un error).
 * Queda registrado con autor y fecha. No deja el saldo negativo.
 */
export async function adjustStamps(input: z.input<typeof adjustSchema>, tx?: Tx) {
  const { customerId, delta, note, authorId } = adjustSchema.parse(input);
  return inTx(tx, async (t) => {
    await lockCustomer(t, customerId);
    const before = await getLoyaltyBalance(customerId, t);
    const after = before + delta;
    if (after < 0) throw new LoyaltyAdjustError(`El cliente tiene ${before} sellos: no se pueden restar ${-delta}.`);
    if (after > MAX_STAMPS) throw new LoyaltyAdjustError(`El máximo es ${MAX_STAMPS} sellos.`);
    await t.insert(loyaltyEntries).values({
      customerId,
      kind: "ajuste_manual",
      delta,
      note: note || null,
      authorId,
    });
    return { before, balance: after };
  });
}

const setSchema = z.object({
  customerId: z.uuid(),
  target: z.number().int().min(0).max(MAX_STAMPS),
  note: z.string().trim().max(200).optional(),
  authorId: z.string().min(1, "Falta quién hizo el ajuste."),
});

/** Deja la tarjeta en un número exacto de sellos (ej. "trae la física con 5"). Si ya tiene ese número, no hace nada. */
export async function setStamps(input: z.input<typeof setSchema>, tx?: Tx) {
  const { customerId, target, note, authorId } = setSchema.parse(input);
  return inTx(tx, async (t) => {
    await lockCustomer(t, customerId);
    const before = await getLoyaltyBalance(customerId, t);
    const delta = target - before;
    if (delta !== 0) {
      await t.insert(loyaltyEntries).values({
        customerId,
        kind: "ajuste_manual",
        delta,
        note: note || null,
        authorId,
      });
    }
    return { before, balance: target };
  });
}
