import "server-only";
import { env } from "@/lib/env";
import { formatArPhone } from "@/lib/phone";
import { formatTime } from "@/lib/format";
import { sendSms } from "@/modules/notifications";
import { getAppointmentDetails } from "./details";
import { dayText } from "./display";
import { manageUrl } from "./token";

const BRAND = "Magníficos Barber";

/** SMS de turno confirmado al cliente y de turno nuevo al barbero. Deduplicados por turno. */
export async function notifyConfirmed(appointmentId: string) {
  const a = await getAppointmentDetails({ id: appointmentId });
  if (!a || a.status !== "confirmado") return;
  const when = `el ${dayText(a.startsAt)} a las ${formatTime(a.startsAt)}`;

  const customerBody = [
    `${BRAND}: tu turno de ${a.serviceName} quedó confirmado para ${when} con ${a.barberName}.`,
    a.isFree ? "Es tu corte gratis: si faltás sin avisar, lo perdés." : null,
    a.discountPercent > 0 ? `Tiene ${a.discountPercent}% de descuento: si faltás sin reprogramar, lo perdés junto con la seña.` : null,
    `Para verlo o reprogramarlo: ${manageUrl(a.id, true)}`,
  ]
    .filter(Boolean)
    .join(" ");

  const tasks = [
    sendSms({
      kind: "turno_confirmado",
      to: a.customerPhone,
      body: customerBody,
      dedupeKey: `turno_confirmado:${a.id}`,
      appointmentId: a.id,
    }),
  ];
  if (a.barberPhone) {
    tasks.push(
      sendSms({
        kind: "barbero_turno_nuevo",
        to: a.barberPhone,
        body: `Turno nuevo: ${a.customerName ?? "Cliente"} (${formatArPhone(a.customerPhone)}), ${a.serviceName}, ${when}.${a.isFree ? " Corte gratis." : ""}${a.discountPercent > 0 ? ` ${a.discountPercent}% de descuento.` : ""}${paidInFull(a) ? " Pagó el total." : ""}`,
        dedupeKey: `barbero_turno_nuevo:${a.id}`,
        appointmentId: a.id,
      }),
    );
  }
  await Promise.all(tasks);
}

/** SMS de cancelación al cliente y al barbero. */
export async function notifyCancelled(appointmentId: string) {
  const a = await getAppointmentDetails({ id: appointmentId });
  if (!a || a.status !== "cancelado") return;
  const when = `el ${dayText(a.startsAt)} a las ${formatTime(a.startsAt)}`;

  const tasks = [
    sendSms({
      kind: "turno_cancelado",
      to: a.customerPhone,
      body: `${BRAND}: cancelaste tu turno de ${a.serviceName} del ${when.replace(/^el /, "")}. Cuando quieras, sacá otro en ${env.NEXT_PUBLIC_APP_URL}/reservar`,
      dedupeKey: `turno_cancelado:${a.id}`,
      appointmentId: a.id,
    }),
  ];
  if (a.barberPhone) {
    tasks.push(
      sendSms({
        kind: "barbero_turno_cancelado",
        to: a.barberPhone,
        body: `Turno cancelado: ${a.customerName ?? "Cliente"}, ${a.serviceName}, ${when}. El horario quedó libre.`,
        dedupeKey: `barbero_turno_cancelado:${a.id}`,
        appointmentId: a.id,
      }),
    );
  }
  await Promise.all(tasks);
}

/** SMS de turno reprogramado. Deduplicado por turno y nuevo horario (se puede mover más de una vez). */
export async function notifyRescheduled(appointmentId: string, previousStartsAt: Date, by: "cliente" | "staff") {
  const a = await getAppointmentDetails({ id: appointmentId });
  if (!a || a.status !== "confirmado") return;
  const when = `el ${dayText(a.startsAt)} a las ${formatTime(a.startsAt)}`;
  const before = `${dayText(previousStartsAt)} a las ${formatTime(previousStartsAt)}`;
  const key = `${a.id}:${a.startsAt.toISOString()}`;

  const tasks = [
    sendSms({
      kind: "turno_reprogramado",
      to: a.customerPhone,
      body: [
        by === "staff"
          ? `${BRAND}: movimos tu turno de ${a.serviceName} para ${when} con ${a.barberName}.`
          : `${BRAND}: reprogramaste tu turno de ${a.serviceName}. Ahora es ${when} con ${a.barberName}.`,
        a.depositArs > 0 && !a.isFree ? "Tu seña sigue valiendo." : null,
        `Para verlo o moverlo: ${manageUrl(a.id, true)}`,
      ]
        .filter(Boolean)
        .join(" "),
      dedupeKey: `turno_reprogramado:${key}`,
      appointmentId: a.id,
    }),
  ];
  if (a.barberPhone && by === "cliente") {
    tasks.push(
      sendSms({
        kind: "barbero_turno_reprogramado",
        to: a.barberPhone,
        body: `Turno reprogramado: ${a.customerName ?? "Cliente"}, ${a.serviceName}. Pasó del ${before} al ${when.replace(/^el /, "")}.`,
        dedupeKey: `barbero_turno_reprogramado:${key}`,
        appointmentId: a.id,
      }),
    );
  }
  await Promise.all(tasks);
}

function paidInFull(a: { isFree: boolean; depositArs: number; priceArs: number; discountPercent: number }) {
  return !a.isFree && a.depositArs > 0 && a.depositArs >= Math.round((a.priceArs * (100 - a.discountPercent)) / 100);
}
