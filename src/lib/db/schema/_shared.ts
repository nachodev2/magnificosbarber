import { timestamp } from "drizzle-orm/pg-core";

/** Todas las fechas van en timestamptz (UTC en la base). La zona del negocio vive en `settings`. */
export const createdAt = () =>
  timestamp("created_at", { withTimezone: true }).notNull().defaultNow();

export const updatedAt = () =>
  timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date());
