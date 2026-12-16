import { LOYALTY_STAMPS_FOR_FREE } from "@/lib/db/schema/loyalty";

/** Cada 7 cortes que suman, el 8º es gratis. */
export const STAMPS_FOR_FREE = LOYALTY_STAMPS_FOR_FREE;

/** Cuánto tiempo mostramos el aviso de "perdiste el corte gratis por no venir". */
export const LOST_FREE_NOTICE_DAYS = 30;

export type LoyaltyCardState = {
  /** Saldo real (SUM(delta)), nunca negativo. */
  balance: number;
  /** Sellos marcados en la tarjeta (0 a 7). */
  stamps: number;
  /** Cortes que faltan para el gratis (0 si ya lo tiene). */
  remaining: number;
  /** Ya puede pedir el 8º gratis. */
  freeReady: boolean;
  /** Sellos de más que quedan para la próxima tarjeta después de canjear. */
  extra: number;
};

/** Regla pura (sin base): cómo se ve la tarjeta para un saldo dado. */
export function cardStateFromBalance(rawBalance: number): LoyaltyCardState {
  const balance = Math.max(0, Math.trunc(rawBalance));
  const freeReady = balance >= STAMPS_FOR_FREE;
  return {
    balance,
    stamps: Math.min(balance, STAMPS_FOR_FREE),
    remaining: freeReady ? 0 : STAMPS_FOR_FREE - balance,
    freeReady,
    extra: freeReady ? balance - STAMPS_FOR_FREE : 0,
  };
}

/** Cuánto descuenta canjear o perder el corte gratis: 7, o lo que haya si un ajuste lo dejó por debajo. */
export function freeCutDebit(balance: number) {
  return -Math.min(STAMPS_FOR_FREE, Math.max(0, balance));
}
