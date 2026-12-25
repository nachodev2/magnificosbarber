/**
 * Cálculo del precio de un turno. Sin dependencias de servidor: lo usan la reserva
 * (servidor, que es la que cobra) y el flujo de reserva (para mostrar los montos).
 *
 * Orden: precio del servicio → descuento del beneficio → seña (% del precio con descuento).
 * Montos en pesos enteros.
 */
export type PaymentMode = "sena" | "total";

export type Quote = {
  /** Precio final del corte, con el descuento aplicado. */
  totalArs: number;
  /** Seña calculada sobre el precio final. 0 = el servicio no pide seña. */
  depositArs: number;
  /** Lo que se cobra ahora (transferencia o Mercado Pago) según el modo elegido. */
  chargeArs: number;
};

export function quote(
  service: { priceArs: number; depositPercent: number },
  opts: { isFree: boolean; discountPercent: number; mode: PaymentMode },
): Quote {
  if (opts.isFree) return { totalArs: 0, depositArs: 0, chargeArs: 0 };
  const totalArs = Math.round((service.priceArs * (100 - opts.discountPercent)) / 100);
  const depositArs = Math.min(totalArs, Math.round((totalArs * service.depositPercent) / 100));
  // Pagar el total solo tiene sentido si el servicio pide seña y es menor que el total.
  const chargeArs = opts.mode === "total" && depositArs > 0 ? totalArs : depositArs;
  return { totalArs, depositArs, chargeArs };
}

/** Montos de la reserva completa: el beneficio es solo del titular, los acompañantes pagan normal. */
export function quoteParty(
  service: { priceArs: number; depositPercent: number },
  opts: { isFree: boolean; discountPercent: number; mode: PaymentMode; people: number },
): Quote {
  const own = quote(service, opts);
  const guest = quote(service, { isFree: false, discountPercent: 0, mode: opts.mode });
  const guests = opts.people - 1;
  return {
    totalArs: own.totalArs + guest.totalArs * guests,
    depositArs: own.depositArs + guest.depositArs * guests,
    chargeArs: own.chargeArs + guest.chargeArs * guests,
  };
}

/** Lo que falta pagar en el local. 0 si es gratis o ya pagó todo. */
export function balanceArs(a: { isFree: boolean; priceArs: number; discountPercent: number; depositArs: number; paid: boolean }) {
  if (a.isFree) return 0;
  const totalArs = Math.round((a.priceArs * (100 - a.discountPercent)) / 100);
  return Math.max(0, totalArs - (a.paid ? a.depositArs : 0));
}

/** Si el cliente puede elegir entre dejar la seña o pagar el corte completo. */
export function canPayInFull(q: Pick<Quote, "totalArs" | "depositArs">, allowFullPayment: boolean) {
  return allowFullPayment && q.depositArs > 0 && q.depositArs < q.totalArs;
}
