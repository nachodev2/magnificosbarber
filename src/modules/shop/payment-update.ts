import "server-only";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/lib/db";
import { customers, orders } from "@/lib/db/schema";
import { notifyShopOrderPaid, type PaymentStatus } from "./deps";
import { commitOrderStock, releaseOrderStock, restockOrder, takeStockWithoutReservation } from "./stock";

const inputSchema = z.object({
  orderId: z.uuid(),
  status: z.enum(["pending", "in_process", "approved", "rejected", "cancelled", "refunded", "charged_back"]),
  mpPaymentId: z.string().min(1),
  amountArs: z.number().int().nonnegative(),
});

export type ShopPaymentUpdate = {
  orderId: string;
  status: PaymentStatus;
  mpPaymentId: string;
  amountArs: number;
};

/**
 * Lo llama el webhook de Mercado Pago (módulo payments) después de validar la firma y
 * consultar el pago a la API. Es idempotente: el mismo aviso dos veces no cambia nada.
 *
 * - approved: el pedido pasa a `pagado` y el stock apartado se descuenta. Si la reserva ya
 *   había vencido, descuenta lo que haya (el admin ve el pedido pagado igual).
 * - rejected: no hace nada. En Checkout Pro el cliente puede reintentar con otra tarjeta;
 *   si no lo hace, la reserva vence sola.
 * - cancelled: libera la reserva y cancela el pedido.
 * - refunded / charged_back: si estaba pagado y no se entregó, se cancela y se repone el stock.
 * - pending / in_process: espera.
 */
export async function onShopPaymentUpdate(input: ShopPaymentUpdate): Promise<void> {
  const { orderId, status, amountArs } = inputSchema.parse(input);

  const paid = await db.transaction(async (tx): Promise<boolean> => {
    const [order] = await tx
      .select({ status: orders.status, totalArs: orders.totalArs })
      .from(orders)
      .where(eq(orders.id, orderId))
      .for("update");
    if (!order) return false;

    if (status === "approved") {
      if (order.status === "pagado" || order.status === "entregado") return false;
      if (amountArs < order.totalArs) {
        console.error(`[shop] Pago de ${amountArs} menor al total ${order.totalArs} del pedido ${orderId}`);
        return false;
      }
      if (order.status === "pendiente_pago") {
        await commitOrderStock(tx, orderId);
      } else {
        // vencido o cancelado: la reserva ya se liberó.
        const complete = await takeStockWithoutReservation(tx, orderId);
        if (!complete) console.warn(`[shop] Pedido ${orderId} pagado tarde y sin stock completo`);
      }
      await tx.update(orders).set({ status: "pagado", holdExpiresAt: null }).where(eq(orders.id, orderId));
      return true;
    }

    if (status === "cancelled" && order.status === "pendiente_pago") {
      await releaseOrderStock(tx, orderId);
      await tx.update(orders).set({ status: "cancelado", holdExpiresAt: null }).where(eq(orders.id, orderId));
      return false;
    }

    if ((status === "refunded" || status === "charged_back") && order.status === "pagado") {
      await restockOrder(tx, orderId);
      await tx.update(orders).set({ status: "cancelado" }).where(eq(orders.id, orderId));
    }
    return false;
  });

  if (paid) {
    const [row] = await db
      .select({ id: orders.id, totalArs: orders.totalArs, customerName: customers.name })
      .from(orders)
      .innerJoin(customers, eq(customers.id, orders.customerId))
      .where(eq(orders.id, orderId));
    if (row) await notifyShopOrderPaid(row).catch((e) => console.error("[shop] aviso de pedido", e));
  }
}
