import "server-only";
import { and, asc, desc, eq, inArray, isNull, or, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { customers, orderItems, orders, payments, productCategories, productImages, products } from "@/lib/db/schema";
import type { OrderStatus } from "./status";
import { availableSql } from "./stock";

export type CatalogProduct = {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  priceArs: number;
  available: number;
  categoryId: string | null;
  image: { url: string; alt: string } | null;
};

export type CatalogCategory = { id: string; name: string; slug: string };

async function firstImages(productIds: string[]) {
  if (!productIds.length) return new Map<string, { url: string; alt: string }>();
  const rows = await db
    .selectDistinctOn([productImages.productId], {
      productId: productImages.productId,
      url: productImages.url,
      alt: productImages.alt,
    })
    .from(productImages)
    .where(inArray(productImages.productId, productIds))
    .orderBy(productImages.productId, asc(productImages.sortOrder));
  return new Map(rows.map((r) => [r.productId, { url: r.url, alt: r.alt }]));
}

/** Catálogo público: productos activos de categorías activas (o sin categoría), con stock disponible. */
export async function getCatalog(): Promise<{ categories: CatalogCategory[]; products: CatalogProduct[] }> {
  const categories = await db
    .select({ id: productCategories.id, name: productCategories.name, slug: productCategories.slug })
    .from(productCategories)
    .where(eq(productCategories.active, true))
    .orderBy(asc(productCategories.sortOrder), asc(productCategories.name));

  const rows = await db
    .select({
      id: products.id,
      slug: products.slug,
      name: products.name,
      description: products.description,
      priceArs: products.priceArs,
      available: availableSql,
      categoryId: products.categoryId,
    })
    .from(products)
    .leftJoin(productCategories, eq(productCategories.id, products.categoryId))
    .where(and(eq(products.active, true), or(isNull(products.categoryId), eq(productCategories.active, true))))
    .orderBy(asc(products.sortOrder), asc(products.name));

  const images = await firstImages(rows.map((r) => r.id));
  const withProducts = new Set(rows.map((r) => r.categoryId));
  return {
    categories: categories.filter((c) => withProducts.has(c.id)),
    products: rows.map((r) => ({ ...r, image: images.get(r.id) ?? null })),
  };
}

export async function getProductBySlug(slug: string) {
  const [row] = await db
    .select({
      id: products.id,
      slug: products.slug,
      name: products.name,
      description: products.description,
      priceArs: products.priceArs,
      available: availableSql,
      categoryName: productCategories.name,
      categoryActive: productCategories.active,
    })
    .from(products)
    .leftJoin(productCategories, eq(productCategories.id, products.categoryId))
    .where(and(eq(products.slug, slug), eq(products.active, true)));
  if (!row || row.categoryActive === false) return null;
  const images = await db
    .select({ id: productImages.id, url: productImages.url, alt: productImages.alt })
    .from(productImages)
    .where(eq(productImages.productId, row.id))
    .orderBy(asc(productImages.sortOrder));
  return { ...row, images };
}

/** Datos frescos de los productos del carrito (precio y stock pueden haber cambiado). */
export async function getCartProducts(ids: string[]) {
  if (!ids.length) return [];
  const rows = await db
    .select({
      id: products.id,
      slug: products.slug,
      name: products.name,
      priceArs: products.priceArs,
      available: availableSql,
      active: products.active,
    })
    .from(products)
    .where(inArray(products.id, ids));
  const images = await firstImages(rows.map((r) => r.id));
  return rows.map((r) => ({ ...r, image: images.get(r.id) ?? null }));
}

/** Un pedido con sus ítems. Si pasás customerId, solo lo devuelve si es de ese cliente. */
export async function getOrder(orderId: string, customerId?: string) {
  const [order] = await db
    .select({
      id: orders.id,
      status: orders.status,
      delivery: orders.delivery,
      totalArs: orders.totalArs,
      holdExpiresAt: orders.holdExpiresAt,
      createdAt: orders.createdAt,
      deliveredAt: orders.deliveredAt,
      customerId: orders.customerId,
      customerName: customers.name,
      customerPhone: customers.phone,
    })
    .from(orders)
    .innerJoin(customers, eq(customers.id, orders.customerId))
    .where(customerId ? and(eq(orders.id, orderId), eq(orders.customerId, customerId)) : eq(orders.id, orderId));
  if (!order) return null;
  const items = await db
    .select({
      productId: orderItems.productId,
      name: orderItems.name,
      unitPriceArs: orderItems.unitPriceArs,
      qty: orderItems.qty,
    })
    .from(orderItems)
    .where(eq(orderItems.orderId, orderId));
  return { ...order, items };
}

export type OrderDetail = NonNullable<Awaited<ReturnType<typeof getOrder>>>;

/** Pedidos pagados que el cliente retira en su próximo turno (para la agenda o el link del turno). */
export async function getPendingPickupOrders(customerId: string) {
  return db
    .select({ id: orders.id, totalArs: orders.totalArs, createdAt: orders.createdAt })
    .from(orders)
    .where(
      and(eq(orders.customerId, customerId), eq(orders.status, "pagado"), eq(orders.delivery, "proximo_turno")),
    )
    .orderBy(asc(orders.createdAt));
}

// ─── Panel ────────────────────────────────────────────────────────────────

export async function adminListCategories() {
  return db
    .select({
      id: productCategories.id,
      name: productCategories.name,
      slug: productCategories.slug,
      active: productCategories.active,
      sortOrder: productCategories.sortOrder,
      productCount: sql<number>`(SELECT count(*) FROM "products" p WHERE p."category_id" = "product_categories"."id")`.mapWith(
        Number,
      ),
    })
    .from(productCategories)
    .orderBy(asc(productCategories.sortOrder), asc(productCategories.name));
}

export async function adminListProducts() {
  const rows = await db
    .select({
      id: products.id,
      name: products.name,
      slug: products.slug,
      priceArs: products.priceArs,
      stock: products.stock,
      stockReserved: products.stockReserved,
      active: products.active,
      categoryId: products.categoryId,
      categoryName: productCategories.name,
    })
    .from(products)
    .leftJoin(productCategories, eq(productCategories.id, products.categoryId))
    .orderBy(asc(productCategories.sortOrder), asc(products.sortOrder), asc(products.name));
  const images = await firstImages(rows.map((r) => r.id));
  return rows.map((r) => ({ ...r, image: images.get(r.id) ?? null }));
}

export async function adminGetProduct(id: string) {
  const [row] = await db.select().from(products).where(eq(products.id, id));
  if (!row) return null;
  const images = await db
    .select({ id: productImages.id, url: productImages.url, alt: productImages.alt })
    .from(productImages)
    .where(eq(productImages.productId, id))
    .orderBy(asc(productImages.sortOrder));
  return { ...row, images };
}

export const ORDER_FILTERS = ["activos", "pendiente_pago", "pagado", "entregado", "cancelados"] as const;
export type OrderFilter = (typeof ORDER_FILTERS)[number];

const filterStatuses: Record<OrderFilter, OrderStatus[]> = {
  activos: ["pagado", "pendiente_pago"],
  pendiente_pago: ["pendiente_pago"],
  pagado: ["pagado"],
  entregado: ["entregado"],
  cancelados: ["cancelado", "vencido"],
};

export async function adminListOrders(filter: OrderFilter) {
  const list = await db
    .select({
      id: orders.id,
      status: orders.status,
      delivery: orders.delivery,
      totalArs: orders.totalArs,
      createdAt: orders.createdAt,
      holdExpiresAt: orders.holdExpiresAt,
      customerName: customers.name,
      customerPhone: customers.phone,
    })
    .from(orders)
    .innerJoin(customers, eq(customers.id, orders.customerId))
    .where(inArray(orders.status, filterStatuses[filter]))
    .orderBy(desc(orders.createdAt))
    .limit(100);

  const items = list.length
    ? await db
        .select({ orderId: orderItems.orderId, name: orderItems.name, qty: orderItems.qty })
        .from(orderItems)
        .where(
          inArray(
            orderItems.orderId,
            list.map((o) => o.id),
          ),
        )
    : [];
  const byOrder = Map.groupBy(items, (i) => i.orderId);
  return list.map((o) => ({ ...o, items: byOrder.get(o.id) ?? [] }));
}

export async function adminOrderCounts() {
  const rows = await db
    .select({ status: orders.status, n: sql<number>`count(*)`.mapWith(Number) })
    .from(orders)
    .groupBy(orders.status);
  return Object.fromEntries(rows.map((r) => [r.status, r.n])) as Partial<Record<OrderStatus, number>>;
}

/** Última preferencia de Mercado Pago del pedido, para "Volver a Mercado Pago" si no terminó de pagar. */
export async function getOrderPreferenceId(orderId: string) {
  const [row] = await db
    .select({ preferenceId: payments.mpPreferenceId })
    .from(payments)
    .where(and(eq(payments.orderId, orderId), eq(payments.kind, "tienda")))
    .orderBy(desc(payments.createdAt))
    .limit(1);
  return row?.preferenceId ?? null;
}
