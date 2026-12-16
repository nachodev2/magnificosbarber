import "server-only";
import { env, requireEnv } from "@/lib/env";
import { TwilioError, twilioConfigured, twilioPost } from "./twilio";

/** Error de envío. `permanent`: no tiene sentido reintentar (ej. número inválido). */
export class SmsDeliveryError extends Error {
  constructor(
    message: string,
    readonly permanent: boolean,
  ) {
    super(message);
    this.name = "SmsDeliveryError";
  }
}

/**
 * Manda un SMS por Twilio Messaging. Sin Twilio configurado, fuera de producción lo imprime
 * en la consola (modo dev) y lo da por enviado; en producción falla y queda para reintentar.
 */
export async function deliverSms(to: string, body: string): Promise<{ providerId: string | null }> {
  if (twilioConfigured("TWILIO_MESSAGING_SERVICE_SID")) {
    try {
      const msg = await twilioPost<{ sid: string }>(
        `https://api.twilio.com/2010-04-01/Accounts/${requireEnv("TWILIO_ACCOUNT_SID")}/Messages.json`,
        { To: to, Body: body, MessagingServiceSid: requireEnv("TWILIO_MESSAGING_SERVICE_SID") },
      );
      return { providerId: msg.sid };
    } catch (error) {
      if (error instanceof TwilioError) {
        // 400/404: número inválido, dado de baja, etc. Reintentar no lo arregla.
        const permanent = error.status === 400 || error.status === 404;
        throw new SmsDeliveryError(`Twilio ${error.code ?? error.status}: ${error.message}`, permanent);
      }
      throw new SmsDeliveryError(error instanceof Error ? error.message : String(error), false);
    }
  }
  if (env.NODE_ENV !== "production") {
    console.info(`\n[sms dev] → ${to}\n${body}\n`);
    return { providerId: null };
  }
  throw new SmsDeliveryError("Twilio Messaging no está configurado (TWILIO_MESSAGING_SERVICE_SID)", false);
}
