import "server-only";
import { and, asc, eq, isNotNull } from "drizzle-orm";
import { db } from "@/lib/db";
import { barbers, customers, orderItems, orders } from "@/lib/db/schema";
import { env } from "@/lib/env";
import { formatArs } from "@/lib/format";
import { formatArPhone } from "@/lib/phone";
import { sendMail } from "@/modules/notifications";
import { DELIVERY_UI } from "./status";

/**
 * Mail al barbero cuando se paga un pedido. Los pedidos no tienen barbero asignado:
 * avisa al primero activo con mail cargado (el dueño, por orden). Deduplicado por pedido.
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
    .select({ email: barbers.email })
    .from(barbers)
    .where(and(eq(barbers.active, true), isNotNull(barbers.email)))
    .orderBy(asc(barbers.sortOrder), asc(barbers.createdAt))
    .limit(1);
  if (!barber?.email) return;

  const items = await db
    .select({ name: orderItems.name, qty: orderItems.qty })
    .from(orderItems)
    .where(eq(orderItems.orderId, orderId));

  const body = [
    `${order.customerName ?? "Cliente"} (${formatArPhone(order.customerPhone)}) pagó un pedido de la tienda:`,
    items.map((i) => `${i.qty}× ${i.name}`).join("\n"),
    `Total ${formatArs(order.totalArs)}. Entrega: ${DELIVERY_UI[order.delivery].label}.`,
    `Lo ves en el panel: ${env.NEXT_PUBLIC_APP_URL}/admin/tienda`,
  ].join("\n\n");

  await sendMail({
    kind: "barbero_pedido_nuevo",
    to: barber.email,
    subject: `Pedido nuevo: ${order.customerName ?? "Cliente"}, ${formatArs(order.totalArs)}`,
    body,
    dedupeKey: `barbero_pedido_nuevo:${order.id}`,
    orderId: order.id,
  });
}
