import "server-only";
import { and, eq, isNotNull, lt } from "drizzle-orm";
import { db } from "@/lib/db";
import { appointments, barbers, customers, payments } from "@/lib/db/schema";
import { env } from "@/lib/env";
import { formatArsCents } from "@/lib/format";
import { formatArPhone } from "@/lib/phone";
import { getSettings } from "@/lib/settings";
import { sendMail } from "@/modules/notifications";
import { autoConfirmActive, getTransferPayment, markTransferReported, transferDueCents } from "@/modules/payments";
import { getAppointmentDetails } from "./details";
import { groupFilter } from "./group";

/**
 * "Ya transferí": el horario se guarda más tiempo mientras se busca el ingreso. NO confirma el
 * turno: eso pasa solo cuando la plata aparece en la cuenta o cuando el admin lo aprueba.
 */
export async function reportTransfer(token: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const a = await getAppointmentDetails({ token });
  if (!a) return { ok: false, error: "No encontramos ese turno." };
  if (a.status === "confirmado") return { ok: true };
  if (a.status !== "pendiente_pago" || !a.holdExpiresAt || a.holdExpiresAt <= new Date()) {
    return { ok: false, error: "Se venció el tiempo para señar. Si ya transferiste, escribinos por WhatsApp." };
  }
  const payment = await getTransferPayment({ kind: "sena", appointmentId: a.leadId });
  if (!payment || payment.status !== "pending") return { ok: false, error: "Este turno no se paga por transferencia." };

  if (await markTransferReported(payment.id)) {
    const { transfer_review_hours: hours } = await getSettings();
    // Nunca más allá de la hora del turno: ahí el horario ya no sirve para otro.
    const until = new Date(Math.min(Date.now() + hours * 60 * 60_000, a.startsAt.getTime()));
    if (until > a.holdExpiresAt) {
      await db
        .update(appointments)
        .set({ holdExpiresAt: until })
        .where(and(groupFilter(a), eq(appointments.status, "pendiente_pago")));
    }
    // Sin búsqueda automática, el único que puede ver la plata es el barbero: se le avisa ya.
    if (!(await autoConfirmActive())) await notifyTransfer(payment.id);
  }
  return { ok: true };
}

/** Minutos que se espera a la búsqueda automática antes de avisarle al barbero. */
const UNSEEN_AFTER_MIN = 15;

/** Cron: transferencias avisadas que siguen sin aparecer en la cuenta. Un solo mail por pago. */
export async function notifyUnseenTransfers() {
  const rows = await db
    .select({ id: payments.id })
    .from(payments)
    .innerJoin(appointments, eq(appointments.id, payments.appointmentId))
    .where(
      and(
        eq(payments.method, "transferencia"),
        eq(payments.status, "pending"),
        isNotNull(payments.reportedAt),
        lt(payments.reportedAt, new Date(Date.now() - UNSEEN_AFTER_MIN * 60_000)),
        eq(appointments.status, "pendiente_pago"),
      ),
    );
  for (const row of rows) await notifyTransfer(row.id);
  return rows.length;
}

async function notifyTransfer(paymentId: string) {
  const [row] = await db
    .select({
      appointmentId: appointments.id,
      amountArs: payments.amountArs,
      centsOff: payments.centsOff,
      email: barbers.email,
      customerName: customers.name,
      customerPhone: customers.phone,
    })
    .from(payments)
    .innerJoin(appointments, eq(appointments.id, payments.appointmentId))
    .innerJoin(barbers, eq(barbers.id, appointments.barberId))
    .innerJoin(customers, eq(customers.id, appointments.customerId))
    .where(eq(payments.id, paymentId));
  if (!row) return;
  const amount = formatArsCents(transferDueCents(row));
  await sendMail({
    kind: "barbero_transferencia",
    to: row.email ?? "",
    subject: `Revisá una transferencia de ${amount}`,
    body: `${row.customerName ?? "Un cliente"} (${formatArPhone(row.customerPhone)}) avisó que transfirió ${amount} y no lo vimos en la cuenta.\n\nFijate si llegó y confirmalo desde el panel:\n${env.NEXT_PUBLIC_APP_URL}/admin`,
    dedupeKey: `barbero_transferencia:${paymentId}`,
    appointmentId: row.appointmentId,
  });
}
