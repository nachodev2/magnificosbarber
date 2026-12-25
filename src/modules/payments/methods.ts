import type { Settings } from "@/lib/settings";

/**
 * Medios de pago que se ofrecen, según Ajustes. Sin dependencias de servidor.
 * La transferencia necesita un alias o CBU cargado. Si no queda ningún medio disponible se usa
 * Mercado Pago: así una seña nunca se queda sin forma de pagarse.
 */
export type PaymentMethod = "transferencia" | "mercado_pago";

export function availablePaymentMethods(
  s: Pick<Settings, "payment_transfer_enabled" | "payment_mp_enabled" | "transfer_alias" | "transfer_cbu">,
): PaymentMethod[] {
  const methods: PaymentMethod[] = [];
  if (s.payment_transfer_enabled && (s.transfer_alias || s.transfer_cbu)) methods.push("transferencia");
  if (s.payment_mp_enabled || methods.length === 0) methods.push("mercado_pago");
  return methods;
}

/** El medio pedido si está disponible; si no, el primero de la lista. */
export function resolvePaymentMethod(methods: PaymentMethod[], wanted?: PaymentMethod | null): PaymentMethod {
  return wanted && methods.includes(wanted) ? wanted : methods[0];
}
