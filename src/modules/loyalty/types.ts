import type { loyaltyEntryKind } from "@/lib/db/schema";

export type LoyaltyEntryKind = (typeof loyaltyEntryKind.enumValues)[number];

export type LoyaltyHistoryItem = {
  id: string;
  kind: LoyaltyEntryKind;
  delta: number;
  note: string | null;
  createdAt: Date;
  /** Del turno, si el movimiento vino de uno. */
  serviceName: string | null;
  barberName: string | null;
  appointmentStartsAt: Date | null;
  /** Quién hizo el ajuste manual (solo para el panel). */
  authorName: string | null;
};

export type NextAppointment = {
  startsAt: Date;
  serviceName: string;
  barberName: string;
  isFree: boolean;
  discountPercent: number;
  rewardText: string | null;
  status: "pendiente_pago" | "confirmado";
  /** Link privado del turno (ver, pagar la seña o reprogramar). null si entró solo con el celular. */
  manageUrl: string | null;
};
