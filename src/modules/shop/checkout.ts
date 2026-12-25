"use server";

import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { orderItems, orders } from "@/lib/db/schema";
import { getSettings } from "@/lib/settings";
import { getCartProducts } from "./queries";
import { destroyCustomerSession, getCustomerSession } from "@/modules/otp/session";
import {
  autoConfirmActive,
  availablePaymentMethods,
  createPreference,
  createTransferPayment,
  getTransferPayment,
  markConfirmationSeen,
  markTransferReported,
  reconcileTransfers,
  resolvePaymentMethod,
  transferDueCents,
  type PaymentMethod,
} from "@/modules/payments";
import { paymentHandlers } from "@/app/api/webhooks/mercadopago/handlers";
import { notifyShopTransfer } from "./notify";
import { OutOfStockError, releaseExpiredShopHolds, releaseOrderStock, reserveStock } from "./stock";

const MAX_QTY = 10;

const checkoutSchema = z.object({
  lines: z
    .array(z.object({ productId: z.uuid(), qty: z.number().int().min(1).max(MAX_QTY) }))
    .min(1, "El carrito está vacío")
    .max(30),
  delivery: z.enum(["proximo_turno", "coordinar"]),
  method: z.enum(["transferencia", "mercado_pago"]).optional(),
});

export type CheckoutInput = z.input<typeof checkoutSchema>;

export type CheckoutResult =
  | { ok: true; orderId: string; url: string }
  | { ok: false; code: "invalid" | "auth" | "payment"; message: string }
  | { ok: false; code: "stock"; message: string; items: { productId: string; name: string; available: number }[] };

/**
 * Inicia la compra: valida, aparta el stock dentro de una transacción, crea el pedido
 * `pendiente_pago` con vencimiento y el pago. Devuelve adónde seguir: Mercado Pago o la página del
 * pedido con los datos para transferir.
 */
export async function startCheckout(input: CheckoutInput): Promise<CheckoutResult> {
  const parsed = checkoutSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, code: "invalid", message: parsed.error.issues[0]?.message ?? "Revisá el carrito" };
  }

  const session = await getCustomerSession();
  if (!session) return { ok: false, code: "auth", message: "Poné tu celular para seguir." };

  // Juntar líneas repetidas del mismo producto.
  const merged = new Map<string, number>();
  for (const l of parsed.data.lines) merged.set(l.productId, Math.min(MAX_QTY, (merged.get(l.productId) ?? 0) + l.qty));
  const lines = [...merged].map(([productId, qty]) => ({ productId, qty }));

  const settings = await getSettings();
  const method = resolvePaymentMethod(availablePaymentMethods(settings), parsed.data.method);
  const holdMinutes = method === "transferencia" ? settings.transfer_hold_minutes : settings.shop_hold_minutes;
  await releaseExpiredShopHolds();

  let order: { id: string; totalArs: number; holdExpiresAt: Date; items: { id: string; name: string; priceArs: number; qty: number }[] };
  try {
    order = await db.transaction(async (tx) => {
      const reserved = await reserveStock(tx, lines);
      const totalArs = reserved.reduce((sum, r) => sum + r.priceArs * r.qty, 0);
      const holdExpiresAt = new Date(Date.now() + holdMinutes * 60_000);
      const [created] = await tx
        .insert(orders)
        .values({ customerId: session.customerId, delivery: parsed.data.delivery, totalArs, holdExpiresAt })
        .returning({ id: orders.id });
      await tx.insert(orderItems).values(
        reserved.map((r) => ({ orderId: created.id, productId: r.id, name: r.name, unitPriceArs: r.priceArs, qty: r.qty })),
      );
      return { id: created.id, totalArs, holdExpiresAt, items: reserved };
    });
  } catch (error) {
    if (error instanceof OutOfStockError) {
      const names = error.items.map((i) => i.name).join(", ");
      return {
        ok: false,
        code: "stock",
        message: `No nos alcanza el stock de: ${names}. Ajustamos tu carrito.`,
        items: error.items,
      };
    }
    throw error;
  }

  try {
    const back = `${env.NEXT_PUBLIC_APP_URL}/tienda/pedido/${order.id}`;
    if (method === "transferencia") {
      await createTransferPayment({ kind: "tienda", orderId: order.id, amountArs: order.totalArs });
      await destroyCustomerSession();
      return { ok: true, orderId: order.id, url: back };
    }
    const pref = await createPreference({
      kind: "tienda",
      orderId: order.id,
      expiresAt: order.holdExpiresAt,
      items: order.items.map((i) => ({ id: i.id, title: i.name, quantity: i.qty, unitPriceArs: i.priceArs })),
      payer: session.name ? { name: session.name } : undefined,
      backUrls: { success: `${back}?estado=ok`, pending: `${back}?estado=pendiente`, failure: `${back}?estado=error` },
    });
    await destroyCustomerSession();
    return { ok: true, orderId: order.id, url: pref.initPoint };
  } catch (error) {
    console.error("[shop] No se pudo crear el pago", error);
    // Sin preferencia no hay forma de pagar: se devuelve el stock al toque.
    await db.transaction(async (tx) => {
      const [row] = await tx
        .update(orders)
        .set({ status: "cancelado", holdExpiresAt: null })
        .where(and(eq(orders.id, order.id), eq(orders.status, "pendiente_pago")))
        .returning({ id: orders.id });
      if (row) await releaseOrderStock(tx, order.id);
    });
    return { ok: false, code: "payment", message: "No pudimos armar el pago. Probá de nuevo en un rato." };
  }
}

/** El cliente abandona un pedido sin pagar: libera el stock en el momento. */
export async function cancelPendingOrder(orderId: string): Promise<{ ok: boolean }> {
  const id = z.uuid().safeParse(orderId);
  if (!id.success) return { ok: false };
  const session = await getCustomerSession();
  if (!session) return { ok: false };
  const ok = await db.transaction(async (tx) => {
    const [row] = await tx
      .update(orders)
      .set({ status: "cancelado", holdExpiresAt: null })
      .where(
        and(eq(orders.id, id.data), eq(orders.customerId, session.customerId), eq(orders.status, "pendiente_pago")),
      )
      .returning({ id: orders.id });
    if (row) await releaseOrderStock(tx, row.id);
    return Boolean(row);
  });
  return { ok };
}

/** Precio y stock actuales de lo que hay en el carrito (vive en el navegador y puede quedar viejo). */
export async function refreshCart(productIds: string[]) {
  const ids = z.array(z.uuid()).max(30).safeParse(productIds);
  if (!ids.success) return [];
  const rows = await getCartProducts(ids.data);
  return rows.map((r) => ({
    id: r.id,
    slug: r.slug,
    name: r.name,
    priceArs: r.priceArs,
    available: r.active ? Math.max(0, r.available) : 0,
    image: r.image,
  }));
}

/** Medios de pago y recargo de Mercado Pago (Ajustes), para el carrito. */
export async function getCheckoutOptions(): Promise<{ methods: PaymentMethod[]; surchargePercent: number }> {
  const settings = await getSettings();
  return { methods: availablePaymentMethods(settings), surchargePercent: settings.mp_surcharge_percent };
}

/** "Ya transferí": aparta los productos más tiempo mientras se busca el ingreso. No confirma nada. */
export async function reportOrderTransfer(orderId: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const id = z.uuid().safeParse(orderId);
  if (!id.success) return { ok: false, error: "No encontramos ese pedido." };
  const payment = await getTransferPayment({ kind: "tienda", orderId: id.data });
  const [order] = await db
    .select({ status: orders.status, holdExpiresAt: orders.holdExpiresAt })
    .from(orders)
    .where(eq(orders.id, id.data));
  if (!payment || !order) return { ok: false, error: "No encontramos ese pedido." };
  if (order.status === "pagado") return { ok: true };
  if (order.status !== "pendiente_pago" || !order.holdExpiresAt || order.holdExpiresAt <= new Date()) {
    return { ok: false, error: "Se venció el tiempo para pagar. Si ya transferiste, escribinos por WhatsApp." };
  }
  if (await markTransferReported(payment.id)) {
    const { transfer_review_hours: hours } = await getSettings();
    await db
      .update(orders)
      .set({ holdExpiresAt: new Date(Date.now() + hours * 60 * 60_000) })
      .where(and(eq(orders.id, id.data), eq(orders.status, "pendiente_pago")));
    if (!(await autoConfirmActive())) await notifyShopTransfer(id.data, transferDueCents(payment));
  }
  await lookForTransfers();
  return { ok: true };
}

/** La página del pedido la llama cada tanto mientras espera que se vea la transferencia. */
export async function checkOrderTransfer(orderId: string): Promise<{ settled: boolean }> {
  const id = z.uuid().safeParse(orderId);
  if (!id.success) return { settled: false };
  await lookForTransfers();
  const [order] = await db.select({ status: orders.status }).from(orders).where(eq(orders.id, id.data));
  if (!order || order.status === "pendiente_pago") return { settled: false };
  if (order.status === "pagado") await markConfirmationSeen({ kind: "tienda", orderId: id.data });
  return { settled: true };
}

async function lookForTransfers() {
  await reconcileTransfers(paymentHandlers).catch((e) => console.error("[shop] buscando transferencias", e));
}
