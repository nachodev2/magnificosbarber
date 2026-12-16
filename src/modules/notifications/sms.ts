import "server-only";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { notifications, type notificationKind } from "@/lib/db/schema";
import { env, requireEnv } from "@/lib/env";
import { twilioConfigured, twilioPost } from "./twilio";

export type NotificationKind = (typeof notificationKind.enumValues)[number];

/**
 * Manda un SMS una sola vez por `dedupeKey` (cada SMS cuesta). Nunca tira error:
 * un aviso que falla no puede romper una reserva ni un webhook. El resultado queda
 * en la tabla `notifications` (status enviado | fallido).
 *
 * Sin Twilio configurado, en desarrollo se imprime en la consola y se marca como enviado.
 */
export async function sendSms(input: {
  kind: NotificationKind;
  to: string;
  body: string;
  dedupeKey: string;
  appointmentId?: string;
  orderId?: string;
}): Promise<{ sent: boolean; skipped?: "duplicado" }> {
  const [row] = await db
    .insert(notifications)
    .values({
      kind: input.kind,
      toPhone: input.to,
      body: input.body,
      dedupeKey: input.dedupeKey,
      appointmentId: input.appointmentId,
      orderId: input.orderId,
    })
    .onConflictDoNothing({ target: notifications.dedupeKey })
    .returning({ id: notifications.id });

  if (!row) return { sent: false, skipped: "duplicado" };

  try {
    let providerId: string | null = null;
    if (twilioConfigured("TWILIO_MESSAGING_SERVICE_SID")) {
      const msg = await twilioPost<{ sid: string }>(
        `https://api.twilio.com/2010-04-01/Accounts/${requireEnv("TWILIO_ACCOUNT_SID")}/Messages.json`,
        {
          To: input.to,
          Body: input.body,
          MessagingServiceSid: requireEnv("TWILIO_MESSAGING_SERVICE_SID"),
        },
      );
      providerId = msg.sid;
    } else if (env.NODE_ENV !== "production") {
      console.info(`[sms dev] → ${input.to}\n${input.body}`);
    } else {
      throw new Error("Twilio Messaging no está configurado (TWILIO_MESSAGING_SERVICE_SID)");
    }
    await db
      .update(notifications)
      .set({ status: "enviado", providerId, sentAt: new Date() })
      .where(eq(notifications.id, row.id));
    return { sent: true };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`[sms] falló ${input.dedupeKey}: ${message}`);
    await db
      .update(notifications)
      .set({ status: "fallido", error: message.slice(0, 500) })
      .where(eq(notifications.id, row.id));
    return { sent: false };
  }
}
