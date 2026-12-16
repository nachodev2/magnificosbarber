/**
 * Módulo notifications: avisos por mail en cola, con reintentos.
 * - sendMail: encola y manda en el momento (si falla, queda para reintentar).
 * - enqueueMail: solo encola (sirve dentro de una transacción); lo manda processMailQueue.
 * - processMailQueue: worker que llama el cron (/api/cron/tareas) y el panel después de encolar.
 * - deliverMail: envío directo sin cola (código de verificación).
 * Proveedor: Resend o SMTP (Gmail). Sin ninguno, fuera de producción los mails salen en la consola.
 */
export { enqueueMail, MAX_ATTEMPTS, processMailQueue, sendMail, type MailInput, type NotificationKind } from "./queue";
export { deliverMail, mailConfigured, MailDeliveryError } from "./provider";
