/**
 * API pública del módulo shop. Los demás módulos importan solo desde acá.
 *
 * - payments (webhook de Mercado Pago): `onShopPaymentUpdate`
 * - notifications (cron): `releaseExpiredShopHolds`
 * - agenda / link del turno: `getPendingPickupOrders` (pedidos pagados para retirar en el turno)
 */
export { onShopPaymentUpdate, type ShopPaymentUpdate } from "./payment-update";
export { releaseExpiredShopHolds } from "./stock";
export { getPendingPickupOrders } from "./queries";
export { ORDER_STATUS_UI, DELIVERY_UI, type OrderStatus, type OrderDelivery } from "./status";
