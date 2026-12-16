/**
 * Módulo loyalty (tarjeta de fidelidad). Los demás módulos importan solo de acá.
 *
 * Lectura: getLoyaltyBalance, getLoyaltyBalances, canRedeemFree, getLoyaltyHistory, getLoyaltyCard.
 * Escritura (desde el panel, después de requireAdmin/requireStaff):
 *   recordFinishedAppointment, recordNoShow, adjustStamps, setStamps.
 * Link privado: getLoyaltyCardPath, getLoyaltyCardUrl.
 */
export {
  canRedeemFree,
  getLoyaltyBalance,
  getLoyaltyBalances,
  getLoyaltyCard,
  getLoyaltyHistory,
  getNextAppointment,
  type LoyaltyCardData,
} from "./queries";
export {
  adjustStamps,
  LoyaltyAdjustError,
  recordFinishedAppointment,
  recordNoShow,
  setStamps,
  type FinishedResult,
} from "./commands";
export { getLoyaltyCardPath, getLoyaltyCardUrl } from "./card-link";
export { cardStateFromBalance, STAMPS_FOR_FREE, type LoyaltyCardState } from "./rules";
export type { LoyaltyEntryKind, LoyaltyHistoryItem, NextAppointment } from "./types";
