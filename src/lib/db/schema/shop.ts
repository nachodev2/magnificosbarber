import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  integer,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { customers } from "./customers";
import { createdAt, updatedAt } from "./_shared";

export const productCategories = pgTable("product_categories", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  slug: text("slug").notNull().unique(),
  active: boolean("active").notNull().default(true),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: createdAt(),
});

/**
 * Stock: `stock` es lo físico y `stock_reserved` lo apartado en checkouts sin pagar.
 * Disponible = stock − stock_reserved.
 * Checkout: reserved += qty. Pago aprobado: stock −= qty y reserved −= qty. Vence: reserved −= qty.
 */
export const products = pgTable(
  "products",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    categoryId: uuid("category_id").references(() => productCategories.id, {
      onDelete: "set null",
    }),
    name: text("name").notNull(),
    slug: text("slug").notNull().unique(),
    description: text("description"),
    priceArs: integer("price_ars").notNull(),
    stock: integer("stock").notNull().default(0),
    stockReserved: integer("stock_reserved").notNull().default(0),
    active: boolean("active").notNull().default(true),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("products_category_idx").on(t.categoryId),
    check("products_price_nonneg", sql`${t.priceArs} >= 0`),
    check(
      "products_stock_valid",
      sql`${t.stock} >= 0 AND ${t.stockReserved} >= 0 AND ${t.stockReserved} <= ${t.stock}`,
    ),
  ],
);

export const productImages = pgTable(
  "product_images",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    productId: uuid("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    url: text("url").notNull(),
    alt: text("alt").notNull().default(""),
    sortOrder: integer("sort_order").notNull().default(0),
  },
  (t) => [index("product_images_product_idx").on(t.productId)],
);

export const orderStatus = pgEnum("order_status", [
  "pendiente_pago",
  "pagado",
  "entregado",
  "cancelado",
  "vencido",
]);

export const orderDelivery = pgEnum("order_delivery", [
  /** "Lo retiro en mi próximo turno" */
  "proximo_turno",
  /** "Coordino con el barbero" (abre WhatsApp) */
  "coordinar",
]);

export const orders = pgTable(
  "orders",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    customerId: uuid("customer_id")
      .notNull()
      .references(() => customers.id, { onDelete: "restrict" }),
    status: orderStatus("status").notNull().default("pendiente_pago"),
    delivery: orderDelivery("delivery").notNull(),
    totalArs: integer("total_ars").notNull(),
    /** Hasta cuándo se mantiene la reserva de stock. */
    holdExpiresAt: timestamp("hold_expires_at", { withTimezone: true }),
    deliveredAt: timestamp("delivered_at", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("orders_customer_idx").on(t.customerId, t.createdAt),
    index("orders_hold_idx").on(t.holdExpiresAt).where(sql`${t.status} = 'pendiente_pago'`),
  ],
);

export const orderItems = pgTable(
  "order_items",
  {
    orderId: uuid("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    productId: uuid("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "restrict" }),
    /** Copia del nombre y el precio al comprar. */
    name: text("name").notNull(),
    unitPriceArs: integer("unit_price_ars").notNull(),
    qty: integer("qty").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.orderId, t.productId] }),
    check("order_items_qty_positive", sql`${t.qty} > 0`),
  ],
);
