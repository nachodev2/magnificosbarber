import "server-only";
import { and, desc, eq, gt, inArray, isNull, lt, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { auditLog, payments, settings as settingsTable } from "@/lib/db/schema";
import { env } from "@/lib/env";
import { getSettings } from "@/lib/settings";
import { listIncomingTransfers, type IncomingTransfer } from "./mercadopago";
import type { PaymentHandlers, PaymentTarget } from "./service";

/**
 * Cobro por transferencia.
 *
 * El banco no avisa quién transfirió, así que cada pago pide un monto que no se repite (la seña
 * menos unos centavos). Con eso alcanza para reconocerlo: el sistema mira los ingresos de la cuenta
 * de Mercado Pago del negocio y, si hay uno con ese monto exacto y posterior al pedido, confirma.
 * Lo que no coincide justo (otro monto, otra cuenta) lo confirma el admin en el panel.
 */

/** Cuánto tiempo se sigue buscando una transferencia. También separa los montos repetidos. */
const LOOKBACK_HOURS = 48;
const MAX_CENTS_OFF = 99;

/** Monto a transferir, en centavos. */
const dueCents = sql<number>`${payments.amountArs} * 100 - ${payments.centsOff}`.mapWith(Number);
export const transferDueCents = (p: { amountArs: number; centsOff: number }) => p.amountArs * 100 - p.centsOff;
/** Espera mínima entre dos consultas a Mercado Pago, aunque haya varios clientes esperando. */
const CHECK_EVERY_SECONDS = 8;
/** El reloj de MP y el nuestro pueden diferir un poco. */
const CLOCK_SKEW_MS = 60_000;

const hoursAgo = (h: number) => new Date(Date.now() - h * 60 * 60_000);

/** Crea el pago por transferencia con un monto que no tenga otro pago reciente. */
export async function createTransferPayment(input: PaymentTarget & { amountArs: number }) {
  return db.transaction(async (tx) => {
    // De a uno: dos reservas simultáneas no pueden elegir el mismo monto.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext('transfer-amount'))`);
    const rows = await tx
      .select({ centsOff: payments.centsOff })
      .from(payments)
      .where(and(eq(payments.method, "transferencia"), eq(payments.amountArs, input.amountArs), gt(payments.createdAt, hoursAgo(LOOKBACK_HOURS + 1))));
    const used = new Set(rows.map((r) => r.centsOff));
    const free = Array.from({ length: MAX_CENTS_OFF }, (_, i) => i + 1).filter((c) => !used.has(c));
    // Sin montos libres (cien reservas iguales en dos días) queda el monto justo y se confirma a mano.
    const centsOff = free.length ? free[Math.floor(Math.random() * free.length)] : 0;
    const [row] = await tx
      .insert(payments)
      .values({
        kind: input.kind,
        method: "transferencia",
        appointmentId: input.kind === "sena" ? input.appointmentId : null,
        orderId: input.kind === "tienda" ? input.orderId : null,
        amountArs: input.amountArs,
        centsOff,
      })
      .returning({ id: payments.id });
    return row;
  });
}

/** Último pago de un turno o pedido, si es por transferencia. */
export async function getTransferPayment(target: PaymentTarget) {
  const [row] = await db
    .select()
    .from(payments)
    .where(target.kind === "sena" ? eq(payments.appointmentId, target.appointmentId) : eq(payments.orderId, target.orderId))
    .orderBy(desc(payments.createdAt))
    .limit(1);
  return row?.method === "transferencia" ? row : null;
}

/** "Ya transferí". Devuelve si es la primera vez que lo toca. */
export async function markTransferReported(paymentId: string) {
  const [row] = await db
    .update(payments)
    .set({ reportedAt: new Date() })
    .where(and(eq(payments.id, paymentId), eq(payments.status, "pending"), isNull(payments.reportedAt)))
    .returning({ id: payments.id });
  return Boolean(row);
}

type Settlement = { mpPaymentId: string; raw: unknown } | { confirmedBy: string };

/**
 * Aprueba una transferencia y avisa al módulo dueño. Idempotente: si ya estaba aprobada no hace nada.
 * Si el módulo falla, el pago vuelve a pendiente para poder reintentar.
 */
export async function settleTransfer(paymentId: string, by: Settlement, handlers: PaymentHandlers): Promise<boolean> {
  const automatic = "mpPaymentId" in by;
  const [row] = await db
    .update(payments)
    .set(
      automatic
        ? { status: "approved", mpPaymentId: by.mpPaymentId, raw: sql`${JSON.stringify(by.raw)}::jsonb` }
        : { status: "approved", confirmedBy: by.confirmedBy },
    )
    .where(and(eq(payments.id, paymentId), eq(payments.method, "transferencia"), eq(payments.status, "pending")))
    .returning();
  if (!row) return false;

  const update = {
    paymentId: row.id,
    kind: row.kind,
    appointmentId: row.appointmentId,
    orderId: row.orderId,
    status: row.status,
    mpPaymentId: row.mpPaymentId ?? "transferencia",
    amountArs: row.amountArs,
  };
  try {
    if (row.kind === "sena" && row.appointmentId) await handlers.sena({ ...update, appointmentId: row.appointmentId });
    else if (row.kind === "tienda" && row.orderId) await handlers.tienda({ ...update, orderId: row.orderId });
  } catch (error) {
    await db
      .update(payments)
      .set({ status: "pending", mpPaymentId: null, confirmedBy: null, raw: null })
      .where(eq(payments.id, row.id));
    throw error;
  }
  return true;
}

/** El admin dice que la plata no llegó. */
export async function rejectTransfer(paymentId: string) {
  const [row] = await db
    .update(payments)
    .set({ status: "cancelled" })
    .where(and(eq(payments.id, paymentId), eq(payments.method, "transferencia"), eq(payments.status, "pending")))
    .returning({ appointmentId: payments.appointmentId, orderId: payments.orderId });
  return row ?? null;
}

/** ¿El sistema puede buscar solo los ingresos? */
export async function autoConfirmActive() {
  return Boolean(env.MP_ACCESS_TOKEN) && (await getSettings()).transfer_auto_confirm;
}

/** Toma el turno para consultar MP. Una sola consulta cada pocos segundos entre todos los pedidos. */
async function claimCheck() {
  const rows = await db
    .insert(settingsTable)
    .values({ key: "transfer_last_check", value: true, updatedAt: new Date() })
    .onConflictDoUpdate({
      target: settingsTable.key,
      set: { updatedAt: new Date() },
      setWhere: lt(settingsTable.updatedAt, new Date(Date.now() - CHECK_EVERY_SECONDS * 1000)),
    })
    .returning({ key: settingsTable.key });
  return rows.length > 0;
}

/**
 * Busca los ingresos nuevos y confirma los pagos que coinciden. La llaman la pantalla del cliente
 * mientras espera, el webhook y el cron. Devuelve cuántos confirmó.
 */
export async function reconcileTransfers(handlers: PaymentHandlers, { force = false } = {}): Promise<number> {
  if (!(await autoConfirmActive())) return 0;
  const pending = await db
    .select({
      id: payments.id,
      createdAt: payments.createdAt,
      due: dueCents,
    })
    .from(payments)
    .where(
      and(eq(payments.method, "transferencia"), eq(payments.status, "pending"), gt(payments.createdAt, hoursAgo(LOOKBACK_HOURS))),
    );
  if (!pending.length || !(force || (await claimCheck()))) return 0;

  const since = new Date(Math.min(...pending.map((p) => p.createdAt.getTime())) - CLOCK_SKEW_MS);
  const incoming = await listIncomingTransfers(since);
  if (!incoming.length) return 0;

  const seen = await db
    .select({ id: payments.mpPaymentId })
    .from(payments)
    .where(inArray(payments.mpPaymentId, incoming.map((t) => t.id)));
  const usedIds = new Set(seen.map((s) => s.id));

  let confirmed = 0;
  for (const { payment, transfer } of matchTransfers(pending, incoming.filter((t) => !usedIds.has(t.id)))) {
    try {
      if (await settleTransfer(payment.id, { mpPaymentId: transfer.id, raw: transfer }, handlers)) confirmed++;
    } catch (error) {
      console.error(`[transferencias] no se pudo confirmar ${payment.id}`, error);
    }
  }
  return confirmed;
}

/** Regla pura: mismo monto exacto, posterior al pedido y sin dudas (un solo pago para ese ingreso). */
export function matchTransfers<P extends { due: number; createdAt: Date }>(pending: P[], incoming: IncomingTransfer[]) {
  const matches: { payment: P; transfer: IncomingTransfer }[] = [];
  const taken = new Set<P>();
  for (const transfer of incoming) {
    const candidates = pending.filter(
      (p) => p.due === Math.round(transfer.amount * 100) && p.createdAt.getTime() - CLOCK_SKEW_MS <= transfer.date.getTime(),
    );
    if (candidates.length !== 1 || taken.has(candidates[0])) continue;
    taken.add(candidates[0]);
    matches.push({ payment: candidates[0], transfer });
  }
  return matches;
}

/** El cliente vio la confirmación en su pantalla: ya no hace falta que el local le avise. */
export async function markConfirmationSeen(target: PaymentTarget) {
  const payment = await getTransferPayment(target);
  if (payment?.status !== "approved" || !payment.reportedAt) return;
  await db.insert(auditLog).values({ action: "resolver_transferencia", entity: "payment", entityId: payment.id, data: { por: "cliente" } });
}
