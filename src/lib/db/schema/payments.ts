import { sql } from "drizzle-orm";
import { check, index, integer, jsonb, pgEnum, pgTable, text, uuid } from "drizzle-orm/pg-core";
import { appointments } from "./appointments";
import { orders } from "./shop";
import { createdAt, updatedAt } from "./_shared";

export const paymentKind = pgEnum("payment_kind", ["sena", "tienda"]);

/** Estados de Mercado Pago que nos importan (se guarda el original en `raw`). */
export const paymentStatus = pgEnum("payment_status", [
  "pending",
  "in_process",
  "approved",
  "rejected",
  "cancelled",
  "refunded",
  "charged_back",
]);

/**
 * Un pago de Mercado Pago, de una seña o de un pedido de la tienda.
 * Se crea con la preferencia (status pending) y lo actualiza el webhook,
 * después de validar la firma y consultar el pago a la API de MP.
 */
export const payments = pgTable(
  "payments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    kind: paymentKind("kind").notNull(),
    appointmentId: uuid("appointment_id").references(() => appointments.id, {
      onDelete: "set null",
    }),
    orderId: uuid("order_id").references(() => orders.id, { onDelete: "set null" }),
    /** Lo que corresponde al negocio (seña, pago completo o total del pedido), sin recargo. */
    amountArs: integer("amount_ars").notNull(),
    /** Recargo de MP (comisiones e impuestos) sumado al cobro. Lo cobrado = amountArs + surchargeArs. */
    surchargeArs: integer("surcharge_ars").notNull().default(0),
    status: paymentStatus("status").notNull().default("pending"),
    mpPreferenceId: text("mp_preference_id").unique(),
    /** Único: el mismo webhook puede llegar varias veces. */
    mpPaymentId: text("mp_payment_id").unique(),
    raw: jsonb("raw"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("payments_appointment_idx").on(t.appointmentId),
    index("payments_order_idx").on(t.orderId),
    check(
      "payments_target",
      sql`(${t.kind} = 'sena' AND ${t.orderId} IS NULL) OR (${t.kind} = 'tienda' AND ${t.appointmentId} IS NULL)`,
    ),
  ],
);
