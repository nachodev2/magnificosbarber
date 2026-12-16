import { onDepositPaymentUpdate } from "@/modules/booking";
import { onShopPaymentUpdate } from "@/modules/shop";
import type { PaymentHandlers } from "@/modules/payments";

/** Quién se entera de cada pago. Lo usan el webhook y el checkout simulado de desarrollo. */
export const paymentHandlers: PaymentHandlers = {
  sena: onDepositPaymentUpdate,
  tienda: onShopPaymentUpdate,
};
