import type { BadgeTone } from "@/components/ui/badge";
import type { orderDelivery, orderStatus } from "@/lib/db/schema";

export type OrderStatus = (typeof orderStatus.enumValues)[number];
export type OrderDelivery = (typeof orderDelivery.enumValues)[number];

export const ORDER_STATUS_UI: Record<OrderStatus, { label: string; tone: BadgeTone }> = {
  pendiente_pago: { label: "Esperando pago", tone: "pending" },
  pagado: { label: "Pagado", tone: "confirmed" },
  entregado: { label: "Entregado", tone: "done" },
  cancelado: { label: "Cancelado", tone: "danger" },
  vencido: { label: "Sin pagar, liberado", tone: "neutral" },
};

export const DELIVERY_UI: Record<OrderDelivery, { label: string; hint: string }> = {
  proximo_turno: {
    label: "Lo retiro en mi próximo turno",
    hint: "Te lo separamos y te lo llevás cuando vengas.",
  },
  coordinar: {
    label: "Coordino con el barbero",
    hint: "Después del pago le escribís por WhatsApp para acordar.",
  },
};
