/**
 * Recargo de Mercado Pago (comisiones del servicio e impuestos). Sin dependencias de servidor:
 * lo usan el cobro (createPreference) y las pantallas que avisan cuánto se va a pagar en MP.
 * El ajuste es `mp_surcharge_percent` (Panel → Ajustes → Pagos).
 */

/** Precio de un ítem en MP: el precio de la app + el recargo, en pesos enteros. */
export function surchargedUnitPrice(priceArs: number, percent: number) {
  if (percent <= 0) return priceArs;
  return Math.round(priceArs * (1 + percent / 100));
}

/** Total que se cobra en MP para una lista de ítems (cada ítem se redondea igual que en la preferencia). */
export function surchargedTotal(items: { unitPriceArs: number; quantity: number }[], percent: number) {
  return items.reduce((sum, i) => sum + surchargedUnitPrice(i.unitPriceArs, percent) * i.quantity, 0);
}

/** 12.61 → "12,61%" · 10 → "10%" */
export function formatPercent(percent: number) {
  return `${percent.toLocaleString("es-AR", { maximumFractionDigits: 2 })}%`;
}
