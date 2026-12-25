/**
 * Módulo payments: transferencia y Mercado Pago Checkout Pro. Cada medio se prende en Ajustes.
 * - availablePaymentMethods(settings): qué se ofrece hoy.
 * - Transferencia (transfers.ts): createTransferPayment pide un monto único y reconcileTransfers
 *   lo busca en los ingresos de la cuenta de MP; si no aparece, el panel lo confirma (settleTransfer).
 * - createPreference({ kind, appointmentId | orderId, items, expiresAt, backUrls }) inserta la fila
 *   en `payments` y devuelve { paymentId, preferenceId, initPoint }.
 * - El webhook (app/api/webhooks/mercadopago) valida la firma, consulta el pago y llama al
 *   handler de cada módulo: booking.onDepositPaymentUpdate y shop.onShopPaymentUpdate.
 * - Sin MP_ACCESS_TOKEN en desarrollo, el checkout es una página simulada (/dev/pago/[id])
 *   que aprueba o rechaza con devPay, por el mismo camino que el webhook.
 */
export {
  checkoutUrl,
  createPreference,
  devPaymentsEnabled,
  devPay,
  getPaymentForDev,
  processMpPayment,
  type PaymentHandlers,
  type PaymentTarget,
  type PaymentKind,
  type PaymentStatus,
  type PaymentUpdate,
} from "./service";
export { availablePaymentMethods, resolvePaymentMethod, type PaymentMethod } from "./methods";
export {
  autoConfirmActive,
  createTransferPayment,
  getTransferPayment,
  markConfirmationSeen,
  markTransferReported,
  reconcileTransfers,
  rejectTransfer,
  settleTransfer,
  transferDueCents,
} from "./transfers";
export { listIncomingTransfers, verifyMpSignature } from "./mercadopago";
