import { formatArs } from "@/lib/format";
import { balanceArs } from "@/modules/booking/pricing";
import type { AppointmentStatus } from "@/modules/appointments/status";

type Payable = {
  status: AppointmentStatus;
  isFree: boolean;
  priceArs: number;
  discountPercent: number;
  depositArs: number;
};

export type PaymentSummary = { paid: string | null; due: string | null };

/** Qué pagó y qué le falta pagar al cliente, para la agenda. null si el turno no se cobra. */
export function paymentSummary(a: Payable): PaymentSummary | null {
  if (a.status === "cancelado" || a.status === "vencido") return null;
  if (a.isFree) return { paid: "No paga: es su corte gratis", due: null };
  if (a.status === "pendiente_pago") return { paid: null, due: `Falta la seña de ${formatArs(a.depositArs)}` };
  if (a.status === "ausente") return a.depositArs > 0 ? { paid: `Dejó ${formatArs(a.depositArs)}`, due: null } : null;
  const due = balanceArs({ ...a, paid: true });
  if (due === 0) return { paid: `Pagó todo (${formatArs(a.depositArs)})`, due: null };
  const paid = a.depositArs > 0 ? `Pagó ${formatArs(a.depositArs)}` : null;
  if (a.status === "finalizado") return { paid, due: `${paid ? "Resto" : "Total"} en el local: ${formatArs(due)}` };
  return { paid, due: `Debe ${formatArs(due)}` };
}
