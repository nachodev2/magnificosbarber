import { sql } from "drizzle-orm";
import { check, index, integer, jsonb, pgEnum, pgTable, smallint, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { appointments } from "./appointments";
import { adminUsers } from "./auth";
import { orders } from "./shop";
import { createdAt, updatedAt } from "./_shared";

export const paymentKind = pgEnum("payment_kind", ["sena", "tienda"]);

/** Cómo paga el cliente. Cada medio se prende o apaga en Ajustes. */
export const paymentMethod = pgEnum("payment_method", ["mercado_pago", "transferencia"]);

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
 * Un pago (de una seña o de un pedido de la tienda), por Mercado Pago o por transferencia.
 * - Mercado Pago: se crea con la preferencia (status pending) y lo actualiza el webhook,
 *   después de validar la firma y consultar el pago a la API de MP.
 * - Transferencia: se crea pending con un monto único. Pasa a approved cuando aparece el ingreso
 *   en la cuenta de Mercado Pago o cuando el admin lo confirma en el panel.
 * En un grupo, `appointmentId` es el turno del titular y el monto es el de todos.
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
    method: paymentMethod("method").notNull().default("mercado_pago"),
    /**
     * Recargo de MP por comisiones e impuestos: cobrado = amountArs + surchargeArs.
     */
    surchargeArs: integer("surcharge_ars").notNull().default(0),
    /** Transferencia: centavos que se restan (1 a 99) para que el monto sea único y se pueda reconocer. */
    centsOff: smallint("cents_off").notNull().default(0),
    status: paymentStatus("status").notNull().default("pending"),
    mpPreferenceId: text("mp_preference_id").unique(),
    /** Único: el mismo webhook puede llegar varias veces, y un ingreso confirma un solo pago. */
    mpPaymentId: text("mp_payment_id").unique(),
    raw: jsonb("raw"),
    /** Transferencia: cuándo el cliente tocó "Ya transferí". */
    reportedAt: timestamp("reported_at", { withTimezone: true }),
    /** Transferencia confirmada a mano: quién. NULL si la detectó el sistema. */
    confirmedBy: text("confirmed_by").references(() => adminUsers.id, { onDelete: "set null" }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("payments_appointment_idx").on(t.appointmentId),
    index("payments_order_idx").on(t.orderId),
    index("payments_transfer_pending_idx")
      .on(t.createdAt)
      .where(sql`${t.method} = 'transferencia' AND ${t.status} = 'pending'`),
    check(
      "payments_target",
      sql`(${t.kind} = 'sena' AND ${t.orderId} IS NULL) OR (${t.kind} = 'tienda' AND ${t.appointmentId} IS NULL)`,
    ),
  ],
);
