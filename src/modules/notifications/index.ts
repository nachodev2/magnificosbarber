/**
 * Módulo notifications: cola de SMS con reintentos.
 * - sendSms: encola y manda en el momento (si falla, queda para reintentar).
 * - enqueueSms: solo encola (sirve dentro de una transacción); lo manda processSmsQueue.
 * - processSmsQueue: worker que llama el cron (/api/cron/tareas) y el panel después de encolar.
 * Sin Twilio, fuera de producción los SMS se imprimen en la consola.
 */
export { enqueueSms, MAX_ATTEMPTS, processSmsQueue, sendSms, type NotificationKind, type SmsInput } from "./queue";
export { TwilioError, twilioConfigured, twilioPost } from "./twilio";
