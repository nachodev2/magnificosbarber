import "server-only";
import { and, eq, inArray, lte, sql } from "drizzle-orm";
import { db, type Tx } from "@/lib/db";
import { orderItems, orders, products } from "@/lib/db/schema";

/**
 * Reglas del stock (ver README, "Stock"):
 *   checkout  → stock_reserved += qty
 *   aprobado  → stock −= qty, stock_reserved −= qty
 *   vence     → stock_reserved −= qty
 * Todo pasa en transacción y con UPDATE condicionales: el CHECK de la tabla impide
 * que el disponible quede negativo aunque dos personas compren lo último a la vez.
 */

export type CartLine = { productId: string; qty: number };

export class OutOfStockError extends Error {
  constructor(public readonly items: { productId: string; name: string; available: number }[]) {
    super("Sin stock suficiente");
  }
}

/** Aparta stock para cada línea. Si alguna no alcanza, tira OutOfStockError (y la transacción se revierte). */
export async function reserveStock(tx: Tx, lines: CartLine[]) {
  const reserved: { id: string; name: string; priceArs: number; qty: number }[] = [];
  const missing: { productId: string; name: string; available: number }[] = [];

  // Orden fijo por id para que dos checkouts concurrentes no se bloqueen en cruz.
  for (const line of [...lines].sort((a, b) => a.productId.localeCompare(b.productId))) {
    const [row] = await tx
      .update(products)
      .set({ stockReserved: sql`${products.stockReserved} + ${line.qty}` })
      .where(
        and(
          eq(products.id, line.productId),
          eq(products.active, true),
          sql`${products.stock} - ${products.stockReserved} >= ${line.qty}`,
        ),
      )
      .returning({ id: products.id, name: products.name, priceArs: products.priceArs });

    if (row) {
      reserved.push({ ...row, qty: line.qty });
    } else {
      const [p] = await tx
        .select({
          name: products.name,
          active: products.active,
          available: sql<number>`${products.stock} - ${products.stockReserved}`.mapWith(Number),
        })
        .from(products)
        .where(eq(products.id, line.productId));
      missing.push({
        productId: line.productId,
        name: p?.name ?? "Producto",
        available: p && p.active ? Math.max(0, p.available) : 0,
      });
    }
  }

  if (missing.length) throw new OutOfStockError(missing);
  return reserved;
}

async function itemsOf(tx: Tx, orderId: string) {
  return tx
    .select({ productId: orderItems.productId, qty: orderItems.qty })
    .from(orderItems)
    .where(eq(orderItems.orderId, orderId));
}

/** Devuelve lo apartado de un pedido. */
export async function releaseOrderStock(tx: Tx, orderId: string) {
  for (const item of await itemsOf(tx, orderId)) {
    await tx
      .update(products)
      .set({ stockReserved: sql`GREATEST(${products.stockReserved} - ${item.qty}, 0)` })
      .where(eq(products.id, item.productId));
  }
}

/** Pago aprobado de un pedido que tenía stock apartado: lo descuenta de verdad. */
export async function commitOrderStock(tx: Tx, orderId: string) {
  for (const item of await itemsOf(tx, orderId)) {
    await tx
      .update(products)
      .set({
        stock: sql`${products.stock} - LEAST(${item.qty}, ${products.stockReserved})`,
        stockReserved: sql`GREATEST(${products.stockReserved} - ${item.qty}, 0)`,
      })
      .where(eq(products.id, item.productId));
  }
}

/**
 * Pago aprobado de un pedido que ya no tenía reserva (llegó tarde o estaba vencido):
 * descuenta lo que haya disponible. Devuelve true si alcanzó para todo.
 */
export async function takeStockWithoutReservation(tx: Tx, orderId: string) {
  let complete = true;
  for (const item of await itemsOf(tx, orderId)) {
    const [row] = await tx
      .select({ available: availableSql })
      .from(products)
      .where(eq(products.id, item.productId))
      .for("update");
    const take = Math.max(0, Math.min(item.qty, row?.available ?? 0));
    if (take < item.qty) complete = false;
    if (take > 0) {
      await tx
        .update(products)
        .set({ stock: sql`${products.stock} - ${take}` })
        .where(eq(products.id, item.productId));
    }
  }
  return complete;
}

/** Repone stock físico (pedido pagado que se cancela antes de entregarse). */
export async function restockOrder(tx: Tx, orderId: string) {
  for (const item of await itemsOf(tx, orderId)) {
    await tx
      .update(products)
      .set({ stock: sql`${products.stock} + ${item.qty}` })
      .where(eq(products.id, item.productId));
  }
}

/**
 * Pasa a `vencido` los pedidos sin pagar cuya reserva venció y libera su stock.
 * Se llama al iniciar cada checkout, al abrir los pedidos en el panel y desde el cron.
 */
export async function releaseExpiredShopHolds(now = new Date()) {
  return db.transaction(async (tx) => {
    const expired = await tx
      .update(orders)
      .set({ status: "vencido" })
      .where(and(eq(orders.status, "pendiente_pago"), lte(orders.holdExpiresAt, now)))
      .returning({ id: orders.id });
    for (const o of expired) await releaseOrderStock(tx, o.id);
    return expired.length;
  });
}

/** Disponible = físico − apartado. */
export const availableSql = sql<number>`${products.stock} - ${products.stockReserved}`.mapWith(Number);

export async function availabilityOf(ids: string[]) {
  if (!ids.length) return new Map<string, number>();
  const rows = await db
    .select({ id: products.id, available: availableSql })
    .from(products)
    .where(inArray(products.id, ids));
  return new Map(rows.map((r) => [r.id, r.available]));
}
