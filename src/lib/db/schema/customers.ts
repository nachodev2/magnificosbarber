import { sql } from "drizzle-orm";
import { index, integer, pgTable, serial, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { createdAt, updatedAt } from "./_shared";

/** Clientes: sin cuenta ni contraseña. El teléfono (E.164, ej. +5493815551234) es la identidad. */
export const customers = pgTable("customers", {
  id: uuid("id").primaryKey().defaultRandom(),
  /** Número de cliente (1, 2, 3…), el que se ve en la tarjeta. Lo asigna la base al crear el cliente. */
  number: serial("number").notNull().unique(),
  phone: text("phone").notNull().unique(),
  /** Nombre y apellido. Se pide la primera vez. */
  name: text("name"),
  /** Opcional: lo dejaron los clientes de antes o lo carga el admin. Adonde llegan los avisos. */
  email: text("email"),
  notes: text("notes"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

/**
 * Intentos de identificación con el celular, para limitarlos por IP. Las columnas del código
 * quedaron de cuando se verificaba por mail y ya no se usan.
 */
export const otpCodes = pgTable(
  "otp_codes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    phone: text("phone").notNull(),
    codeHash: text("code_hash"),
    /** Adónde se mandó el código. Si es la primera vez, también el nombre: se guardan en el cliente recién al validar. */
    email: text("email"),
    name: text("name"),
    ip: text("ip"),
    attempts: integer("attempts").notNull().default(0),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    consumedAt: timestamp("consumed_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [
    index("otp_codes_phone_created_idx").on(t.phone, t.createdAt),
    index("otp_codes_ip_created_idx").on(t.ip, t.createdAt),
  ],
);

/** Sesión corta del cliente mientras reserva o compra. Se guarda solo el hash del token de la cookie. */
export const customerSessions = pgTable(
  "customer_sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    customerId: uuid("customer_id")
      .notNull()
      .references(() => customers.id, { onDelete: "cascade" }),
    tokenHash: text("token_hash").notNull().unique(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true }).default(sql`now()`),
    createdAt: createdAt(),
  },
  (t) => [index("customer_sessions_customer_idx").on(t.customerId)],
);
