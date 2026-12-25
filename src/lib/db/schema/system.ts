import { sql } from "drizzle-orm";
import { index, integer, jsonb, pgEnum, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { appointments } from "./appointments";
import { orders } from "./shop";
import { createdAt } from "./_shared";

/** Configuración editable por el admin, clave → valor JSON. Tipos y defaults en src/lib/settings.ts. */
export const settings = pgTable("settings", {
  key: text("key").primaryKey(),
  value: jsonb("value").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});

export const notificationKind = pgEnum("notification_kind", [
  "turno_confirmado",
  "recordatorio_24h",
  "recordatorio_2h",
  "turno_cancelado",
  "corte_gratis_perdido",
  "barbero_turno_nuevo",
  "barbero_turno_cancelado",
  "barbero_pedido_nuevo",
  "turno_reprogramado",
  "barbero_turno_reprogramado",
  "barbero_transferencia",
]);

export const notificationChannel = pgEnum("notification_channel", ["mail", "whatsapp"]);

export const notificationStatus = pgEnum("notification_status", ["pendiente", "enviado", "fallido"]);

/**
 * Cola y registro de avisos por mail y WhatsApp. `dedupe_key` único evita mandar dos veces el mismo aviso
 * ej. "recordatorio_24h:<appointment_id>:<starts_at>".
 * `pendiente` = por enviar (o reintentando): el cron toma los que tienen `next_attempt_at`
 * vencido. `fallido` = se rindió (error permanente o sin más reintentos).
 */
export const notifications = pgTable(
  "notifications",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    kind: notificationKind("kind").notNull(),
    channel: notificationChannel("channel").notNull().default("mail"),
    /** Datos de la plantilla de WhatsApp, en orden. NULL en los mails. */
    templateParams: jsonb("template_params").$type<string[]>(),
    /** Mail o celular (E.164) del destinatario. */
    toAddress: text("to_address").notNull(),
    subject: text("subject").notNull().default(""),
    body: text("body").notNull(),
    status: notificationStatus("status").notNull().default("pendiente"),
    dedupeKey: text("dedupe_key").notNull().unique(),
    providerId: text("provider_id"),
    error: text("error"),
    /** Intentos de envío hechos. */
    attempts: integer("attempts").notNull().default(0),
    /** Cuándo se puede volver a intentar (también sirve de "lease" mientras uno lo está mandando). */
    nextAttemptAt: timestamp("next_attempt_at", { withTimezone: true }).notNull().defaultNow(),
    appointmentId: uuid("appointment_id").references(() => appointments.id, {
      onDelete: "set null",
    }),
    orderId: uuid("order_id").references(() => orders.id, { onDelete: "set null" }),
    sentAt: timestamp("sent_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [
    index("notifications_appointment_idx").on(t.appointmentId),
    index("notifications_queue_idx")
      .on(t.nextAttemptAt)
      .where(sql`${t.status} = 'pendiente'`),
  ],
);

/** Quién cambió qué y cuándo, para acciones sensibles del panel. */
export const auditLog = pgTable(
  "audit_log",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    actorId: text("actor_id"),
    action: text("action").notNull(),
    entity: text("entity").notNull(),
    entityId: text("entity_id"),
    data: jsonb("data"),
    createdAt: createdAt(),
  },
  (t) => [index("audit_log_entity_idx").on(t.entity, t.entityId)],
);
