/**
 * Módulo booking: reserva pública con seña.
 * - onDepositPaymentUpdate: lo llama el webhook de Mercado Pago (kind "sena").
 * - expireStaleHolds: libera turnos cuya seña no se pagó a tiempo (la agenda también puede llamarla).
 * - queueAppointmentReminders: encola los recordatorios 24 h y 2 h (lo llama el cron).
 * - manageUrl: link privado del turno, para mostrarlo en la agenda o en la tarjeta.
 * - Reprogramar (los turnos señados no se cancelan): rescheduleAppointment,
 *   getRescheduleAvailability y las reglas hasPaidDeposit / canCancel / canReschedule.
 */
export { onDepositPaymentUpdate } from "./deposit";
export { expireStaleHolds, getBookingCatalog } from "./queries";
export { manageUrl } from "./token";
export { notifyCancelled, notifyConfirmed } from "./notify";
export { notifyUnseenTransfers } from "./transfer";
export { balanceArs } from "./pricing";
export { getGroup, groupFilter } from "./group";
export { queueAppointmentReminders } from "./reminders";
export { getAppointmentDetails } from "./details";
export { getRescheduleAvailability, rescheduleAppointment, type RescheduleResult } from "./reschedule";
export { canCancel, canReschedule, hasPaidDeposit } from "./rules";
