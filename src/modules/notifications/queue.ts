import "server-only";
import { and, asc, eq, inArray, lte, sql } from "drizzle-orm";
import { db, type Tx } from "@/lib/db";
import { appointments, notifications, type notificationKind } from "@/lib/db/schema";
import { deliverMail, MailDeliveryError } from "./provider";
import { deliverWhatsapp } from "./whatsapp";

export type NotificationKind = (typeof notificationKind.enumValues)[number];

export type MailInput = {
  kind: NotificationKind;
  /** Mail del destinatario. */
  to: string;
  subject: string;
  body: string;
  /** Único por aviso: si ya existe, no se encola de nuevo. */
  dedupeKey: string;
  appointmentId?: string;
  orderId?: string;
};

/** Intentos máximos antes de darlo por fallido. */
export const MAX_ATTEMPTS = 5;
/** Espera antes de cada reintento, en minutos (después del 1º, 2º, 3º y 4º intento fallido). */
const BACKOFF_MIN = [1, 5, 15, 60];
/** Mientras alguien lo está mandando, nadie más lo toma por este tiempo. */
const LEASE_MIN = 2;

const minutesFromNow = (m: number) => new Date(Date.now() + m * 60_000);

/** Recordatorios que no se mandan si el turno ya no está confirmado o cambió de horario. */
const REMINDER_KINDS: NotificationKind[] = ["recordatorio_24h", "recordatorio_2h"];

/**
 * Deja un mail en la cola (estado `pendiente`). Se puede llamar dentro de una transacción:
 * si la transacción se revierte, el mail no queda. Lo manda el cron (`processMailQueue`) o
 * quien llame a `processMailQueue` después del commit. Devuelve el id, o null si era duplicado.
 */
export async function enqueueMail(input: MailInput, executor: Tx | typeof db = db): Promise<string | null> {
  if (!input.to) return null;
  const [row] = await executor
    .insert(notifications)
    .values({
      kind: input.kind,
      toAddress: input.to,
      subject: input.subject,
      body: input.body,
      dedupeKey: input.dedupeKey,
      appointmentId: input.appointmentId,
      orderId: input.orderId,
    })
    .onConflictDoNothing({ target: notifications.dedupeKey })
    .returning({ id: notifications.id });
  return row?.id ?? null;
}

/** Deja un aviso por WhatsApp en la cola. `params` completa la plantilla, en orden. */
export async function enqueueWhatsapp(input: Omit<MailInput, "subject"> & { params: string[] }): Promise<string | null> {
  if (!input.to) return null;
  const [row] = await db
    .insert(notifications)
    .values({
      kind: input.kind,
      channel: "whatsapp",
      toAddress: input.to,
      body: input.body,
      templateParams: input.params,
      dedupeKey: input.dedupeKey,
      appointmentId: input.appointmentId,
    })
    .onConflictDoNothing({ target: notifications.dedupeKey })
    .returning({ id: notifications.id });
  return row?.id ?? null;
}

/**
 * Encola y manda en el momento. Nunca tira error: un aviso que falla no puede romper una
 * reserva ni un webhook. Si falla, queda en la cola y el cron lo reintenta.
 * Si `to` está vacío (cliente sin mail cargado), no hace nada.
 */
export async function sendMail(input: MailInput): Promise<{ sent: boolean; skipped?: "duplicado" | "sin_mail" }> {
  if (!input.to) return { sent: false, skipped: "sin_mail" };
  try {
    const [row] = await db
      .insert(notifications)
      .values({
        kind: input.kind,
        toAddress: input.to,
        subject: input.subject,
        body: input.body,
        dedupeKey: input.dedupeKey,
        appointmentId: input.appointmentId,
        orderId: input.orderId,
        // Lo tomamos nosotros: el cron no lo agarra mientras lo mandamos.
        nextAttemptAt: minutesFromNow(LEASE_MIN),
      })
      .onConflictDoNothing({ target: notifications.dedupeKey })
      .returning({ id: notifications.id, attempts: notifications.attempts });
    if (!row) return { sent: false, skipped: "duplicado" };
    const sent = await attempt({ id: row.id, kind: input.kind, attempts: row.attempts, channel: "mail", templateParams: null, toAddress: input.to, subject: input.subject, body: input.body });
    return { sent };
  } catch (error) {
    console.error(`[mail] no se pudo registrar ${input.dedupeKey}`, error);
    return { sent: false };
  }
}

/** Un intento de envío de una fila ya tomada. Actualiza el estado según el resultado. */
async function attempt(row: {
  id: string;
  kind: NotificationKind;
  attempts: number;
  channel: "mail" | "whatsapp";
  templateParams: string[] | null;
  toAddress: string;
  subject: string;
  body: string;
}): Promise<boolean> {
  const attempts = row.attempts + 1;
  try {
    const { providerId } =
      row.channel === "whatsapp"
        ? await deliverWhatsapp(REMINDER_KINDS.includes(row.kind) ? "recordatorio" : "confirmado", row.toAddress, row.templateParams ?? [])
        : await deliverMail({ to: row.toAddress, subject: row.subject, text: row.body });
    await db
      .update(notifications)
      .set({ status: "enviado", providerId, sentAt: new Date(), attempts, error: null })
      .where(eq(notifications.id, row.id));
    return true;
  } catch (error) {
    const message = (error instanceof Error ? error.message : String(error)).slice(0, 500);
    const permanent = error instanceof MailDeliveryError && error.permanent;
    const giveUp = permanent || attempts >= MAX_ATTEMPTS;
    console.error(`[avisos] falló (intento ${attempts}${giveUp ? ", no se reintenta" : ""}): ${message}`);
    await db
      .update(notifications)
      .set({
        status: giveUp ? "fallido" : "pendiente",
        attempts,
        error: message,
        nextAttemptAt: minutesFromNow(BACKOFF_MIN[Math.min(attempts, BACKOFF_MIN.length) - 1]),
      })
      .where(eq(notifications.id, row.id));
    return false;
  }
}

/**
 * Worker de la cola: toma hasta `limit` mails pendientes cuyo turno de envío llegó y los manda.
 * Seguro con corridas en paralelo (FOR UPDATE SKIP LOCKED + lease). Lo llama el cron.
 */
export async function processMailQueue({ limit = 30, budgetMs = 8_000 } = {}) {
  const startedAt = Date.now();
  const due = db
    .select({ id: notifications.id })
    .from(notifications)
    .where(and(eq(notifications.status, "pendiente"), lte(notifications.nextAttemptAt, sql`now()`)))
    .orderBy(asc(notifications.nextAttemptAt))
    .limit(limit)
    .for("update", { skipLocked: true });

  const rows = await db
    .update(notifications)
    .set({ nextAttemptAt: minutesFromNow(LEASE_MIN) })
    .where(inArray(notifications.id, due))
    .returning({
      id: notifications.id,
      kind: notifications.kind,
      attempts: notifications.attempts,
      channel: notifications.channel,
      templateParams: notifications.templateParams,
      toAddress: notifications.toAddress,
      subject: notifications.subject,
      body: notifications.body,
      dedupeKey: notifications.dedupeKey,
      appointmentId: notifications.appointmentId,
    });

  const result = { sent: 0, failed: 0, discarded: 0 };
  for (const [i, row] of rows.entries()) {
    // Sin pasarse del tiempo de la función: lo que quede, lo toma la próxima corrida.
    if (Date.now() - startedAt > budgetMs) {
      await db
        .update(notifications)
        .set({ nextAttemptAt: new Date() })
        .where(inArray(notifications.id, rows.slice(i).map((r) => r.id)));
      break;
    }
    if (REMINDER_KINDS.includes(row.kind) && (await isStaleReminder(row))) {
      await db
        .update(notifications)
        .set({ status: "fallido", error: "Descartado: el turno ya no está confirmado en ese horario." })
        .where(eq(notifications.id, row.id));
      result.discarded++;
      continue;
    }
    if (await attempt(row)) result.sent++;
    else result.failed++;
  }
  return result;
}

/** Un recordatorio vale si el turno sigue confirmado, en el mismo horario y todavía no pasó. */
async function isStaleReminder(row: { appointmentId: string | null; dedupeKey: string }) {
  if (!row.appointmentId) return true;
  const [a] = await db
    .select({ status: appointments.status, startsAt: appointments.startsAt })
    .from(appointments)
    .where(eq(appointments.id, row.appointmentId));
  if (!a || a.status !== "confirmado" || a.startsAt.getTime() <= Date.now()) return true;
  return !row.dedupeKey.endsWith(a.startsAt.toISOString());
}
