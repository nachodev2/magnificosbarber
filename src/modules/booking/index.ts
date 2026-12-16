/**
 * Módulo booking: reserva pública con seña.
 * - onDepositPaymentUpdate: lo llama el webhook de Mercado Pago (kind "sena").
 * - expireStaleHolds: libera turnos cuya seña no se pagó a tiempo (la agenda también puede llamarla).
 * - manageUrl: link privado del turno, para mostrarlo en la agenda o en la tarjeta.
 */
export { onDepositPaymentUpdate } from "./deposit";
export { expireStaleHolds, getBookingCatalog } from "./queries";
export { manageUrl } from "./token";
export { notifyCancelled, notifyConfirmed } from "./notify";
