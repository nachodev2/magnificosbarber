
/** Default: cada 7 cortes que suman, el 8º es gratis. El admin lo cambia en Ajustes (ver LoyaltyProgram). */
// Sin importar el esquema: este archivo también corre en el navegador. Igual a LOYALTY_STAMPS_FOR_FREE.
export const STAMPS_FOR_FREE = 7;

/**
 * Programa de la tarjeta, configurable en Ajustes: cuántos cortes hay que juntar y qué se gana
 * en el siguiente (corte gratis, un % de descuento o un regalo a elección del admin).
 */
export type LoyaltyProgram = {
  cutsRequired: number;
  reward: "corte_gratis" | "descuento" | "regalo";
  discountPercent: number;
  /** Qué se lleva cuando el beneficio es "regalo". Lo escribe el admin. */
  giftText: string;
};

export const DEFAULT_PROGRAM: LoyaltyProgram = { cutsRequired: STAMPS_FOR_FREE, reward: "corte_gratis", discountPercent: 50, giftText: "" };

/** "corte gratis" · "50% de descuento" · lo que escribió el admin */
export function rewardLabel(p: LoyaltyProgram) {
  if (p.reward === "regalo") return p.giftText.trim() || "regalo";
  return p.reward === "corte_gratis" ? "corte gratis" : `${p.discountPercent}% de descuento`;
}

/** "Cada 7 cortes, el 8º es gratis" · "Cada 5 cortes, 50% de descuento en el 6º" */
export function programSummary(p: LoyaltyProgram) {
  const next = `${p.cutsRequired + 1}º`;
  if (p.reward === "regalo") return `Cada ${p.cutsRequired} cortes, en el ${next} te llevás: ${rewardLabel(p)}`;
  return p.reward === "corte_gratis"
    ? `Cada ${p.cutsRequired} cortes, el ${next} es gratis`
    : `Cada ${p.cutsRequired} cortes, ${p.discountPercent}% de descuento en el ${next}`;
}

/** Cuánto tiempo mostramos el aviso de "perdiste el corte gratis por no venir". */
export const LOST_FREE_NOTICE_DAYS = 30;

export type LoyaltyCardState = {
  /** Saldo real (SUM(delta)), nunca negativo. */
  balance: number;
  /** Sellos marcados en la tarjeta (0 a cutsRequired). */
  stamps: number;
  /** Cortes que faltan para el gratis (0 si ya lo tiene). */
  remaining: number;
  /** Ya puede pedir el 8º gratis. */
  freeReady: boolean;
  /** Sellos de más que quedan para la próxima tarjeta después de canjear. */
  extra: number;
};

/** Regla pura (sin base): cómo se ve la tarjeta para un saldo dado. */
export function cardStateFromBalance(rawBalance: number, cutsRequired: number = STAMPS_FOR_FREE): LoyaltyCardState {
  const balance = Math.max(0, Math.trunc(rawBalance));
  const freeReady = balance >= cutsRequired;
  return {
    balance,
    stamps: Math.min(balance, cutsRequired),
    remaining: freeReady ? 0 : cutsRequired - balance,
    freeReady,
    extra: freeReady ? balance - cutsRequired : 0,
  };
}

/**
 * Cuánto descuenta canjear o perder el beneficio: los cortes del programa, o lo que haya
 * si un ajuste lo dejó por debajo. Después vuelve a juntar desde cero (más los sellos de más).
 */
export function freeCutDebit(balance: number, cutsRequired: number = STAMPS_FOR_FREE) {
  return -Math.min(cutsRequired, Math.max(0, balance));
}
