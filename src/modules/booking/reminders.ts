import "server-only";
import { and, eq, gt, inArray, isNotNull, lte, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { appointments, barbers, customers, notifications, services } from "@/lib/db/schema";
import { BUSINESS_TIME_ZONE, formatTime } from "@/lib/format";
import { getSettings } from "@/lib/settings";
import { enqueueMail, enqueueWhatsapp, whatsappConfigured } from "@/modules/notifications";
import { dayText } from "./display";
import { manageUrl } from "./token";

const HOUR = 60 * 60_000;
const MIN = 60_000;

/**
 * Ventanas de cada recordatorio. Con el cron cada 10–15 min cada turno cae en la ventana
 * varias veces, pero el `dedupe_key` (tipo + turno + horario) hace que salga una sola vez.
 * Si el turno se reprograma, el horario cambia y vuelve a corresponder recordatorio.
 *
 * `quietAfterConfirm`: no se recuerda un turno recién confirmado o reprogramado (el mail de
 * confirmación ya avisó), ej. si reservás a las 9 para las 11 no te llega "te esperamos a las 11".
 */
const RULES = [
  { kind: "recordatorio_24h", from: 3 * HOUR, to: 24 * HOUR, quietAfterConfirm: 6 * HOUR },
  { kind: "recordatorio_2h", from: 20 * MIN, to: 2 * HOUR, quietAfterConfirm: 1 * HOUR },
] as const;

const ymd = new Intl.DateTimeFormat("en-CA", { timeZone: BUSINESS_TIME_ZONE });

/** "hoy" | "mañana" | "el martes 17 de diciembre" (en hora de Tucumán). */
function relativeDay(at: Date, now: Date) {
  const day = ymd.format(at);
  if (day === ymd.format(now)) return "hoy";
  if (day === ymd.format(new Date(now.getTime() + 24 * HOUR))) return "mañana";
  return `el ${dayText(at)}`;
}

/**
 * Encola los recordatorios al cliente (24 h y 2 h antes) de los turnos confirmados: por WhatsApp si
 * está configurado; si no, por mail a quienes lo dejaron.
 * Lo llama el cron; después el worker de notifications los manda.
 */
export async function queueAppointmentReminders(now = new Date()) {
  const viaWhatsapp = await whatsappConfigured();
  const lastConfirm = db
    .select({
      appointmentId: notifications.appointmentId,
      at: sql<Date>`max(${notifications.createdAt})`.as("at"),
    })
    .from(notifications)
    .where(inArray(notifications.kind, ["turno_confirmado", "turno_reprogramado"]))
    .groupBy(notifications.appointmentId)
    .as("last_confirm");

  const rows = await db
    .select({
      id: appointments.id,
      startsAt: appointments.startsAt,
      createdAt: appointments.createdAt,
      confirmedAt: lastConfirm.at,
      customerEmail: customers.email,
      customerPhone: customers.phone,
      customerName: customers.name,
      serviceName: services.name,
      barberName: barbers.name,
    })
    .from(appointments)
    .innerJoin(customers, eq(customers.id, appointments.customerId))
    .innerJoin(services, eq(services.id, appointments.serviceId))
    .innerJoin(barbers, eq(barbers.id, appointments.barberId))
    .leftJoin(lastConfirm, eq(lastConfirm.appointmentId, appointments.id))
    .where(
      and(
        eq(appointments.status, "confirmado"),
        // Los acompañantes comparten celular con el titular: un solo recordatorio por grupo.
        eq(appointments.guestNumber, 0),
        viaWhatsapp ? undefined : isNotNull(customers.email),
        gt(appointments.startsAt, new Date(now.getTime() + RULES[1].from)),
        lte(appointments.startsAt, new Date(now.getTime() + RULES[0].to)),
      ),
    );

  const { business_address: address } = await getSettings();
  let queued = 0;

  for (const a of rows) {
    const untilStart = a.startsAt.getTime() - now.getTime();
    const confirmedAt = new Date(a.confirmedAt ?? a.createdAt);
    const rule = RULES.find((r) => untilStart > r.from && untilStart <= r.to);
    if (!rule || now.getTime() - confirmedAt.getTime() < rule.quietAfterConfirm) continue;

    const name = a.customerName?.split(" ")[0];
    const when = `${relativeDay(a.startsAt, now)} a las ${formatTime(a.startsAt)}`;
    const body =
      rule.kind === "recordatorio_24h"
        ? `${name ? `${name}, t` : "T"}e esperamos ${when} para tu ${a.serviceName} con ${a.barberName}.\n\nSi no llegás, reprogramalo acá:\n${manageUrl(a.id, true)}`
        : `${name ? `${name}, t` : "T"}e esperamos ${when}${address ? ` en ${address}` : ""}. ¡Nos vemos!`;

    const dedupeKey = `${rule.kind}:${a.id}:${a.startsAt.toISOString()}`;
    if (viaWhatsapp) {
      const params = [name ?? "¿cómo va?", when, a.serviceName, manageUrl(a.id, true)];
      if (await enqueueWhatsapp({ kind: rule.kind, to: a.customerPhone, body, params, dedupeKey, appointmentId: a.id })) queued++;
      continue;
    }

    const id = await enqueueMail({
      kind: rule.kind,
      to: a.customerEmail ?? "",
      subject: rule.kind === "recordatorio_24h" ? `Recordatorio: tu turno es ${when}` : `Te esperamos ${when}`,
      body,
      dedupeKey,
      appointmentId: a.id,
    });
    if (id) queued++;
  }
  return queued;
}
