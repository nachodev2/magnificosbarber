import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  date,
  index,
  integer,
  pgEnum,
  pgTable,
  primaryKey,
  smallint,
  text,
  time,
  uuid,
} from "drizzle-orm/pg-core";
import { adminUsers } from "./auth";
import { createdAt, updatedAt } from "./_shared";

/**
 * Barberos, servicios y horarios. Todo lo carga el admin: nada fijo en el código.
 * Modo "un solo barbero" = hay exactamente 1 barbero activo (no hay flag aparte).
 */
export const barbers = pgTable("barbers", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  /** Celular en E.164 para avisos al barbero (turno nuevo, cancelación, pedido). */
  phone: text("phone"),
  /** Adonde le llegan los avisos de turnos y pedidos. */
  email: text("email"),
  photoUrl: text("photo_url"),
  active: boolean("active").notNull().default(true),
  sortOrder: integer("sort_order").notNull().default(0),
  /** Login futuro del barbero en el panel. */
  adminUserId: text("admin_user_id").references(() => adminUsers.id, { onDelete: "set null" }),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const services = pgTable(
  "services",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    description: text("description"),
    durationMin: integer("duration_min").notNull(),
    /** Montos en pesos enteros (ARS, sin centavos). */
    priceArs: integer("price_ars").notNull(),
    /** Seña como % del precio final (con descuento, si tiene). 0 = sin seña. */
    depositPercent: smallint("deposit_percent").notNull().default(0),
    /** Si el corte suma un sello para el corte gratis. */
    countsForLoyalty: boolean("counts_for_loyalty").notNull().default(true),
    active: boolean("active").notNull().default(true),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    check("services_duration_positive", sql`${t.durationMin} > 0`),
    check("services_price_nonneg", sql`${t.priceArs} >= 0`),
    check("services_deposit_percent_range", sql`${t.depositPercent} >= 0 AND ${t.depositPercent} <= 100`),
  ],
);

export const barberServices = pgTable(
  "barber_services",
  {
    barberId: uuid("barber_id")
      .notNull()
      .references(() => barbers.id, { onDelete: "cascade" }),
    serviceId: uuid("service_id")
      .notNull()
      .references(() => services.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.barberId, t.serviceId] })],
);

/** Franjas semanales. Un día puede tener varias (ej. 10–13 y 16–21). Hora local del negocio. */
export const schedules = pgTable(
  "schedules",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    barberId: uuid("barber_id")
      .notNull()
      .references(() => barbers.id, { onDelete: "cascade" }),
    /** 0 = domingo … 6 = sábado (igual que Date#getDay). */
    weekday: smallint("weekday").notNull(),
    startTime: time("start_time").notNull(),
    endTime: time("end_time").notNull(),
  },
  (t) => [
    index("schedules_barber_weekday_idx").on(t.barberId, t.weekday),
    check("schedules_weekday_range", sql`${t.weekday} BETWEEN 0 AND 6`),
    check("schedules_time_order", sql`${t.startTime} < ${t.endTime}`),
  ],
);

export const scheduleExceptionKind = pgEnum("schedule_exception_kind", [
  /** Cierra: feriado, vacaciones o un bloqueo puntual. */
  "bloqueo",
  /** Abre fuera del horario habitual. */
  "apertura_extra",
]);

/**
 * Excepciones por fecha. barber_id NULL = aplica a toda la barbería (ej. feriado).
 * start/end NULL en un bloqueo = todo el día.
 */
export const scheduleExceptions = pgTable(
  "schedule_exceptions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    barberId: uuid("barber_id").references(() => barbers.id, { onDelete: "cascade" }),
    date: date("date").notNull(),
    kind: scheduleExceptionKind("kind").notNull().default("bloqueo"),
    startTime: time("start_time"),
    endTime: time("end_time"),
    reason: text("reason"),
    createdAt: createdAt(),
  },
  (t) => [
    index("schedule_exceptions_date_idx").on(t.date),
    check(
      "schedule_exceptions_times",
      sql`(${t.startTime} IS NULL AND ${t.endTime} IS NULL AND ${t.kind} = 'bloqueo')
        OR (${t.startTime} IS NOT NULL AND ${t.endTime} IS NOT NULL AND ${t.startTime} < ${t.endTime})`,
    ),
  ],
);
