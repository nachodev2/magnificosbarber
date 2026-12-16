/**
 * Módulo payments: Mercado Pago Checkout Pro.
 * - createPreference({ kind, appointmentId | orderId, items, expiresAt, backUrls }) inserta la fila
 *   en `payments` y devuelve { paymentId, preferenceId, initPoint }.
 * - El webhook (app/api/webhooks/mercadopago) valida la firma, consulta el pago y llama al
 *   handler de cada módulo: booking.onDepositPaymentUpdate y shop.onShopPaymentUpdate.
 */
export {
  checkoutUrl,
  createPreference,
  processMpPayment,
  type PaymentHandlers,
  type PaymentKind,
  type PaymentStatus,
  type PaymentUpdate,
} from "./service";
export { verifyMpSignature } from "./mercadopago";
