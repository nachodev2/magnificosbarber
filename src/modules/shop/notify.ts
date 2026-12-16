import "server-only";
import { and, asc, eq, isNotNull } from "drizzle-orm";
import { db } from "@/lib/db";
import { barbers, customers, orderItems, orders } from "@/lib/db/schema";
import { formatArs } from "@/lib/format";
import { formatArPhone } from "@/lib/phone";
import { sendSms } from "@/modules/notifications";
import { DELIVERY_UI } from "./status";

/**
 * SMS al barbero cuando se paga un pedido. Los pedidos no tienen barbero asignado:
 * avisa al primero activo con celular cargado (el dueño, por orden). Deduplicado por pedido.
 */
export async function notifyShopOrderPaid(orderId: string) {
  const [order] = await db
    .select({
      id: orders.id,
      totalArs: orders.totalArs,
      delivery: orders.delivery,
      customerName: customers.name,
      customerPhone: customers.phone,
    })
    .from(orders)
    .innerJoin(customers, eq(customers.id, orders.customerId))
    .where(eq(orders.id, orderId));
  if (!order) return;

  const [barber] = await db
    .select({ phone: barbers.phone })
    .from(barbers)
    .where(and(eq(barbers.active, true), isNotNull(barbers.phone)))
    .orderBy(asc(barbers.sortOrder), asc(barbers.createdAt))
    .limit(1);
  if (!barber?.phone) return;

  const items = await db
    .select({ name: orderItems.name, qty: orderItems.qty })
    .from(orderItems)
    .where(eq(orderItems.orderId, orderId));

  const body = [
    `Pedido nuevo de la tienda: ${order.customerName ?? "Cliente"} (${formatArPhone(order.customerPhone)}).`,
    items.map((i) => `${i.qty}× ${i.name}`).join(", ") + ".",
    `Total ${formatArs(order.totalArs)}. ${DELIVERY_UI[order.delivery].label}.`,
  ].join(" ");

  await sendSms({
    kind: "barbero_pedido_nuevo",
    to: barber.phone,
    body,
    dedupeKey: `barbero_pedido_nuevo:${order.id}`,
    orderId: order.id,
  });
}
