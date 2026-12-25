import "server-only";
import { env } from "@/lib/env";
import { formatArPhone } from "@/lib/phone";
import { formatTime } from "@/lib/format";
import { enqueueWhatsapp, processMailQueue, sendMail, whatsappConfigured } from "@/modules/notifications";
import { getTransferPayment } from "@/modules/payments";
import { getAppointmentDetails } from "./details";
import { dayText } from "./display";
import { getGroup } from "./group";
import { manageUrl } from "./token";

/** Mail de turno confirmado al cliente y de turno nuevo al barbero. Deduplicados por turno. */
export async function notifyConfirmed(appointmentId: string) {
  const a = await getAppointmentDetails({ id: appointmentId });
  if (!a || a.status !== "confirmado") return;
  const when = `el ${dayText(a.startsAt)} a las ${formatTime(a.startsAt)}`;
  const name = a.customerName?.split(" ")[0];
  const group = a.groupId ? await getGroup(a) : [];
  const times = group.map((g) => formatTime(g.startsAt)).join(", ");
  // Si alguno del grupo se quedó sin lugar por pagar tarde, el barbero lo tiene que saber.
  const missing = group.filter((g) => g.status !== "confirmado").length;

  const customerBody = [
    `${name ? `${name}, t` : "T"}u turno de ${a.serviceName} quedó confirmado para ${when} con ${a.barberName}.`,
    group.length > 1 ? `Son ${group.length} personas. Horarios: ${times}.` : null,
    a.isFree ? "Es tu corte gratis: si faltás sin avisar, lo perdés." : null,
    a.discountPercent > 0 ? `Tiene ${a.discountPercent}% de descuento: si faltás sin reprogramar, lo perdés junto con la seña.` : null,
    a.rewardText ? `Usás tu beneficio: ${a.rewardText}. Si faltás sin reprogramar, lo perdés junto con la seña.` : null,
    `Para verlo o reprogramarlo, entrá acá:\n${manageUrl(a.id, true)}`,
  ]
    .filter(Boolean)
    .join("\n\n");

  // Si el pago tardó en verificarse, a la persona se le dijo que le íbamos a avisar por WhatsApp.
  const transfer = await getTransferPayment({ kind: "sena", appointmentId: a.leadId });
  const waited = transfer?.reportedAt ? Date.now() - transfer.reportedAt.getTime() > 60_000 : false;
  if (waited && !a.customerEmail && (await whatsappConfigured())) {
    const id = await enqueueWhatsapp({
      kind: "turno_confirmado",
      to: a.customerPhone,
      body: customerBody,
      params: [name ?? "¿cómo va?", `${dayText(a.startsAt)} a las ${formatTime(a.startsAt)}`, a.serviceName, manageUrl(a.id, true)],
      dedupeKey: `turno_confirmado:${a.id}`,
      appointmentId: a.id,
    });
    if (id) await processMailQueue({ limit: 5 }).catch((e) => console.error("[booking] aviso por WhatsApp", e));
  }

  await Promise.all([
    sendMail({
      kind: "turno_confirmado",
      to: a.customerEmail ?? "",
      subject: `Turno confirmado: ${dayText(a.startsAt)}, ${formatTime(a.startsAt)}`,
      body: customerBody,
      dedupeKey: `turno_confirmado:${a.id}`,
      appointmentId: a.id,
    }),
    sendMail({
      kind: "barbero_turno_nuevo",
      to: a.barberEmail ?? "",
      subject: `Turno nuevo: ${a.customerName ?? "Cliente"}, ${dayText(a.startsAt)} ${formatTime(a.startsAt)}`,
      body: `${a.customerName ?? "Cliente"} (${formatArPhone(a.customerPhone)}) reservó ${a.serviceName} para ${when}.${a.isFree ? "\n\nEs su corte gratis." : ""}${a.discountPercent > 0 ? `\n\nTiene ${a.discountPercent}% de descuento.` : ""}${a.rewardText ? `\n\nUsa su beneficio: ${a.rewardText}.` : ""}${group.length > 1 ? `\n\nVienen ${group.length} personas: ${times}.` : ""}${missing ? `\n\nOjo: ${missing} de esos horarios no se pudo confirmar. Revisá la agenda.` : ""}${paidInFull(a) ? "\n\nPagó el total." : ""}`,
      dedupeKey: `barbero_turno_nuevo:${a.id}`,
      appointmentId: a.id,
    }),
  ]);
}

/** Mail de cancelación al cliente y al barbero. */
export async function notifyCancelled(appointmentId: string) {
  const a = await getAppointmentDetails({ id: appointmentId });
  if (!a || a.status !== "cancelado") return;
  const when = `${dayText(a.startsAt)} a las ${formatTime(a.startsAt)}`;

  await Promise.all([
    sendMail({
      kind: "turno_cancelado",
      to: a.customerEmail ?? "",
      subject: "Cancelaste tu turno",
      body: `Cancelaste tu turno de ${a.serviceName} del ${when}.\n\nCuando quieras, sacá otro acá:\n${env.NEXT_PUBLIC_APP_URL}/reservar`,
      dedupeKey: `turno_cancelado:${a.id}`,
      appointmentId: a.id,
    }),
    sendMail({
      kind: "barbero_turno_cancelado",
      to: a.barberEmail ?? "",
      subject: `Turno cancelado: ${a.customerName ?? "Cliente"}, ${when}`,
      body: `${a.customerName ?? "Cliente"} canceló ${a.serviceName} del ${when}. El horario quedó libre.`,
      dedupeKey: `barbero_turno_cancelado:${a.id}`,
      appointmentId: a.id,
    }),
  ]);
}

/** Mail de turno reprogramado. Deduplicado por turno y nuevo horario (se puede mover más de una vez). */
export async function notifyRescheduled(appointmentId: string, previousStartsAt: Date, by: "cliente" | "staff") {
  const a = await getAppointmentDetails({ id: appointmentId });
  if (!a || a.status !== "confirmado") return;
  const when = `el ${dayText(a.startsAt)} a las ${formatTime(a.startsAt)}`;
  const before = `${dayText(previousStartsAt)} a las ${formatTime(previousStartsAt)}`;
  const key = `${a.id}:${a.startsAt.toISOString()}`;

  const tasks = [
    sendMail({
      kind: "turno_reprogramado",
      to: a.customerEmail ?? "",
      subject: `Tu turno ahora es el ${dayText(a.startsAt)}, ${formatTime(a.startsAt)}`,
      body: [
        by === "staff"
          ? `Movimos tu turno de ${a.serviceName} para ${when} con ${a.barberName}.`
          : `Reprogramaste tu turno de ${a.serviceName}. Ahora es ${when} con ${a.barberName}.`,
        a.depositArs > 0 && !a.isFree ? "Tu seña sigue valiendo." : null,
        `Para verlo o moverlo, entrá acá:\n${manageUrl(a.id, true)}`,
      ]
        .filter(Boolean)
        .join("\n\n"),
      dedupeKey: `turno_reprogramado:${key}`,
      appointmentId: a.id,
    }),
  ];
  if (by === "cliente") {
    tasks.push(
      sendMail({
        kind: "barbero_turno_reprogramado",
        to: a.barberEmail ?? "",
        subject: `Turno reprogramado: ${a.customerName ?? "Cliente"}`,
        body: `${a.customerName ?? "Cliente"} movió ${a.serviceName}: pasó del ${before} al ${when.replace(/^el /, "")}.`,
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
