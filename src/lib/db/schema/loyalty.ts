import { sql } from "drizzle-orm";
import { index, integer, pgEnum, pgTable, text, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { appointments } from "./appointments";
import { adminUsers } from "./auth";
import { customers } from "./customers";
import { createdAt } from "./_shared";

/**
 * Movimientos de la tarjeta. El saldo de sellos = SUM(delta) del cliente.
 * - corte: +1 al finalizar un turno de un servicio que suma (nunca al reservar ni al pagar).
 * - ajuste_manual: el admin carga cortes de la tarjeta física o corrige (author_id obligatorio).
 * - canje: −7 al finalizar el turno gratis.
 * - perdida_ausencia: deja el saldo en 0 si no vino al turno gratis.
 */
export const loyaltyEntryKind = pgEnum("loyalty_entry_kind", [
  "corte",
  "ajuste_manual",
  "canje",
  "perdida_ausencia",
]);

export const LOYALTY_STAMPS_FOR_FREE = 7;

export const loyaltyEntries = pgTable(
  "loyalty_entries",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    customerId: uuid("customer_id")
      .notNull()
      .references(() => customers.id, { onDelete: "cascade" }),
    appointmentId: uuid("appointment_id").references(() => appointments.id, {
      onDelete: "set null",
    }),
    kind: loyaltyEntryKind("kind").notNull(),
    delta: integer("delta").notNull(),
    note: text("note"),
    authorId: text("author_id").references(() => adminUsers.id, { onDelete: "set null" }),
    createdAt: createdAt(),
  },
  (t) => [
    index("loyalty_entries_customer_idx").on(t.customerId, t.createdAt),
    /** Idempotencia: un turno suma (o canjea, o pierde) una sola vez. */
    uniqueIndex("loyalty_entries_appointment_kind_uq")
      .on(t.appointmentId, t.kind)
      .where(sql`${t.appointmentId} IS NOT NULL`),
  ],
);
