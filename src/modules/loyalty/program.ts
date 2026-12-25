import "server-only";
import { getSettings } from "@/lib/settings";
import type { LoyaltyProgram } from "./rules";

/** Programa vigente de la tarjeta, según los Ajustes del panel. */
export async function getLoyaltyProgram(): Promise<LoyaltyProgram> {
  const s = await getSettings();
  return { cutsRequired: s.loyalty_cuts_required, reward: s.loyalty_reward, discountPercent: s.loyalty_discount_percent, giftText: s.loyalty_gift_text };
}
