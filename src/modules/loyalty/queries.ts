import "server-only";
import { and, asc, desc, eq, gt, inArray, or, sql } from "drizzle-orm";
import { db, type Tx } from "@/lib/db";
import {
  adminUsers,
  appointments,
  barbers,
  customers,
  loyaltyEntries,
  services,
} from "@/lib/db/schema";
import { manageUrl } from "@/modules/booking";
import { publicName } from "@/modules/otp/name";
import { getLoyaltyProgram } from "./program";
import { cardStateFromBalance, LOST_FREE_NOTICE_DAYS } from "./rules";
import type { LoyaltyHistoryItem, NextAppointment } from "./types";

type Executor = typeof db | Tx;

/** Saldo de sellos del cliente = SUM(delta). Pasá `tx` si lo usás dentro de una transacción. */
export async function getLoyaltyBalance(customerId: string, tx: Executor = db): Promise<number> {
  const [row] = await tx
    .select({ balance: sql<number>`coalesce(sum(${loyaltyEntries.delta}), 0)::int` })
    .from(loyaltyEntries)
    .where(eq(loyaltyEntries.customerId, customerId));
  return Math.max(0, row?.balance ?? 0);
}

/** Saldos de varios clientes de una (listado del panel). Los que no tienen movimientos dan 0. */
export async function getLoyaltyBalances(customerIds: string[]): Promise<Map<string, number>> {
  const result = new Map<string, number>(customerIds.map((id) => [id, 0]));
  if (customerIds.length === 0) return result;
  const rows = await db
    .select({
      customerId: loyaltyEntries.customerId,
      balance: sql<number>`coalesce(sum(${loyaltyEntries.delta}), 0)::int`,
    })
    .from(loyaltyEntries)
    .where(inArray(loyaltyEntries.customerId, customerIds))
    .groupBy(loyaltyEntries.customerId);
  for (const r of rows) result.set(r.customerId, Math.max(0, r.balance));
  return result;
}

/** ¿Puede pedir el corte gratis? (7 sellos o más). Para la pregunta "¿Es tu corte gratis?" de la reserva. */
export async function canRedeemFree(customerId: string, tx: Executor = db): Promise<boolean> {
  const [balance, program] = await Promise.all([getLoyaltyBalance(customerId, tx), getLoyaltyProgram()]);
  return balance >= program.cutsRequired;
}

/** Movimientos de la tarjeta, del más nuevo al más viejo. */
export async function getLoyaltyHistory(
  customerId: string,
  { limit = 50 }: { limit?: number } = {},
): Promise<LoyaltyHistoryItem[]> {
  return db
    .select({
      id: loyaltyEntries.id,
      kind: loyaltyEntries.kind,
      delta: loyaltyEntries.delta,
      note: loyaltyEntries.note,
      createdAt: loyaltyEntries.createdAt,
      serviceName: services.name,
      barberName: barbers.name,
      appointmentStartsAt: appointments.startsAt,
      authorName: adminUsers.name,
    })
    .from(loyaltyEntries)
    .leftJoin(appointments, eq(appointments.id, loyaltyEntries.appointmentId))
    .leftJoin(services, eq(services.id, appointments.serviceId))
    .leftJoin(barbers, eq(barbers.id, appointments.barberId))
    .leftJoin(adminUsers, eq(adminUsers.id, loyaltyEntries.authorId))
    .where(eq(loyaltyEntries.customerId, customerId))
    .orderBy(desc(loyaltyEntries.createdAt))
    .limit(limit);
}

/** Próximo turno vigente (confirmado, o esperando la seña dentro del bloqueo). */
export async function getNextAppointment(customerId: string, now = new Date()): Promise<NextAppointment | null> {
  const [row] = await db
    .select({
      id: appointments.id,
      startsAt: appointments.startsAt,
      serviceName: services.name,
      barberName: barbers.name,
      isFree: appointments.isFree,
      discountPercent: appointments.discountPercent,
      rewardText: appointments.rewardText,
      status: appointments.status,
    })
    .from(appointments)
    .innerJoin(services, eq(services.id, appointments.serviceId))
    .innerJoin(barbers, eq(barbers.id, appointments.barberId))
    .where(
      and(
        eq(appointments.customerId, customerId),
        gt(appointments.startsAt, now),
        or(
          eq(appointments.status, "confirmado"),
          and(eq(appointments.status, "pendiente_pago"), gt(appointments.holdExpiresAt, now)),
        ),
      ),
    )
    .orderBy(asc(appointments.startsAt))
    .limit(1);
  if (!row) return null;
  const { id, ...rest } = row;
  return { ...rest, status: row.status as NextAppointment["status"], manageUrl: manageUrl(id) };
}

/**
 * Todo lo que muestra la tarjeta pública. null si el cliente no existe.
 * `limited`: entró solo con el celular, sin verificar que sea suyo. No se muestran el apellido, el
 * historial ni el link del turno, porque con ese link se puede mover o cancelar.
 */
export async function getLoyaltyCard(customerId: string, { now = new Date(), limited = false } = {}) {
  const [customer] = await db
    .select({
      id: customers.id,
      number: customers.number,
      name: customers.name,
      phone: customers.phone,
      createdAt: customers.createdAt,
    })
    .from(customers)
    .where(eq(customers.id, customerId))
    .limit(1);
  if (!customer) return null;

  const [balance, history, nextAppointment, program] = await Promise.all([
    getLoyaltyBalance(customerId),
    getLoyaltyHistory(customerId, { limit: 30 }),
    getNextAppointment(customerId, now),
    getLoyaltyProgram(),
  ]);

  const noticeFrom = now.getTime() - LOST_FREE_NOTICE_DAYS * 24 * 60 * 60 * 1000;
  const lostFree = history.find((e) => e.kind === "perdida_ausencia" && e.createdAt.getTime() >= noticeFrom);

  const name = customer.name?.trim() || null;
  return {
    limited,
    customer: {
      id: customer.id,
      number: customer.number,
      name: limited && name ? publicName(name) : name,
      firstName: name?.split(/\s+/)[0] ?? null,
      memberSince: customer.createdAt,
      /** Últimos 4 del celular, como el final de una tarjeta. */
      phoneLast4: customer.phone.replace(/\D/g, "").slice(-4),
    },
    state: cardStateFromBalance(balance, program.cutsRequired),
    program,
    history: limited ? [] : history,
    nextAppointment: nextAppointment && (limited ? { ...nextAppointment, manageUrl: null } : nextAppointment),
    lostFreeAt: lostFree?.createdAt ?? null,
  };
}

export type LoyaltyCardData = NonNullable<Awaited<ReturnType<typeof getLoyaltyCard>>>;
