import "server-only";
import type { paymentStatus } from "@/lib/db/schema";

/**
 * Lo que la tienda usa de otros módulos (otp y payments), en un solo lugar.
 *
 * TEMPORAL: `otp` y `payments` llegan con la rama de reservas. Hasta que estén en `dev`,
 * estas funciones son stubs con la misma firma acordada. Cuando mergeen, reemplazá cada
 * cuerpo por el import real:
 *   export { getCustomerSession } from "@/modules/otp";
 *   export { createPreference } from "@/modules/payments";
 */

export type PaymentStatus = (typeof paymentStatus.enumValues)[number];

export type CustomerSession = { customerId: string; phone: string; name: string | null };

export async function getCustomerSession(): Promise<CustomerSession | null> {
  return null;
}

export type PreferenceInput = {
  kind: "tienda";
  orderId: string;
  items: { title: string; quantity: number; unitPriceArs: number }[];
  externalReference: string;
  /** Mercado Pago no acepta el pago después de esta fecha (coincide con el vencimiento de la reserva de stock). */
  expiresAt: Date;
  backUrls?: { success: string; pending: string; failure: string };
};

export type PreferenceResult = { paymentId: string; preferenceId: string; initPoint: string };

export async function createPreference(input: PreferenceInput): Promise<PreferenceResult> {
  void input;
  throw new Error("Mercado Pago todavía no está conectado (falta el módulo payments).");
}

/**
 * Aviso al barbero de un pedido pagado (SMS). TEMPORAL hasta que exista `modules/notifications`:
 *   import { sendSms } from "@/modules/notifications";
 */
export async function notifyShopOrderPaid(order: { id: string; customerName: string | null; totalArs: number }) {
  void order;
}
