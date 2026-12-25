import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  integer,
  pgEnum,
  pgTable,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { barbers, services } from "./catalog";
import { customers } from "./customers";
import { createdAt, updatedAt } from "./_shared";

/**
 * pendiente_pago → confirmado → en_curso → finalizado | cancelado | ausente
 * `vencido`: la seña no se pagó dentro del bloqueo y el horario se liberó.
 */
export const appointmentStatus = pgEnum("appointment_status", [
  "pendiente_pago",
  "confirmado",
  "en_curso",
  "finalizado",
  "cancelado",
  "ausente",
  "vencido",
]);

export const cancelledBy = pgEnum("cancelled_by", ["cliente", "admin", "sistema"]);

/** Estados que ocupan el horario. Debe coincidir con la restricción de exclusión (migración 0001). */
export const BLOCKING_STATUSES = ["pendiente_pago", "confirmado", "en_curso"] as const;

/**
 * Turnos. Los turnos dobles los impide Postgres con una restricción de exclusión
 * (barber_id, tstzrange(starts_at, ends_at)) para los estados que bloquean.
 * Ver drizzle/0001_appointments_no_overlap.sql.
 */
export const appointments = pgTable(
  "appointments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    customerId: uuid("customer_id")
      .notNull()
      .references(() => customers.id, { onDelete: "restrict" }),
    barberId: uuid("barber_id")
      .notNull()
      .references(() => barbers.id, { onDelete: "restrict" }),
    serviceId: uuid("service_id")
      .notNull()
      .references(() => services.id, { onDelete: "restrict" }),
    startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
    endsAt: timestamp("ends_at", { withTimezone: true }).notNull(),
    status: appointmentStatus("status").notNull().default("pendiente_pago"),
    /** Canje del corte gratis: no pide seña y nace confirmado. */
    isFree: boolean("is_free").notNull().default(false),
    /**
     * Canje del beneficio en modo "descuento" (el admin elige corte gratis o % de descuento).
     * Se copia el % al reservar: si el admin lo cambia después, este turno no cambia. Sí pide seña.
     */
    discountPercent: smallint("discount_percent").notNull().default(0),
    /**
     * Canje del beneficio en modo "regalo": el texto que cargó el admin (ej. "Perfilado de barba").
     * Se copia al reservar. El turno se paga normal y el regalo se entrega en el local.
     */
    rewardText: text("reward_text"),
    /** Turnos reservados juntos (titular y acompañantes). NULL = vino solo. */
    groupId: uuid("group_id"),
    /** 0 = titular; 1, 2, 3… = acompañantes. Solo el turno del titular suma a la tarjeta. */
    guestNumber: smallint("guest_number").notNull().default(0),
    /** Copia del precio y la seña al momento de reservar (el admin puede cambiarlos después). */
    priceArs: integer("price_ars").notNull(),
    depositArs: integer("deposit_ars").notNull(),
    /** Hasta cuándo se guarda el horario mientras se paga la seña. */
    holdExpiresAt: timestamp("hold_expires_at", { withTimezone: true }),
    /** Timer del corte. */
    startedAt: timestamp("started_at", { withTimezone: true }),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
    /** Hash del token del link privado para ver o cancelar el turno. */
    manageTokenHash: text("manage_token_hash").notNull().unique(),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
    cancelledBy: cancelledBy("cancelled_by"),
    notes: text("notes"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("appointments_barber_starts_idx").on(t.barberId, t.startsAt),
    index("appointments_customer_idx").on(t.customerId, t.startsAt),
    index("appointments_group_idx").on(t.groupId),
    index("appointments_hold_idx")
      .on(t.holdExpiresAt)
      .where(sql`${t.status} = 'pendiente_pago'`),
    check("appointments_time_order", sql`${t.startsAt} < ${t.endsAt}`),
    check(
      "appointments_free_no_deposit",
      sql`NOT ${t.isFree} OR (${t.depositArs} = 0 AND ${t.status} <> 'pendiente_pago')`,
    ),
    check("appointments_discount_range", sql`${t.discountPercent} BETWEEN 0 AND 100`),
    check("appointments_single_reward", sql`(${t.isFree})::int + (${t.discountPercent} > 0)::int + (${t.rewardText} IS NOT NULL)::int <= 1`),
    check("appointments_guest_no_reward", sql`${t.guestNumber} = 0 OR (NOT ${t.isFree} AND ${t.discountPercent} = 0 AND ${t.rewardText} IS NULL)`),
    /** Un solo descuento activo por cliente (como el corte gratis, ver migración 0001). */
    uniqueIndex("appointments_one_active_discount_per_customer")
      .on(t.customerId)
      .where(sql`${t.discountPercent} > 0 AND ${t.status} IN ('pendiente_pago', 'confirmado', 'en_curso')`),
    uniqueIndex("appointments_one_active_gift_per_customer")
      .on(t.customerId)
      .where(sql`${t.rewardText} IS NOT NULL AND ${t.status} IN ('pendiente_pago', 'confirmado', 'en_curso')`),
    check(
      "appointments_timer_order",
      sql`${t.finishedAt} IS NULL OR (${t.startedAt} IS NOT NULL AND ${t.startedAt} <= ${t.finishedAt})`,
    ),
  ],
);
