-- Evita turnos dobles a nivel base de datos: un barbero no puede tener dos turnos
-- que se pisen mientras estén pendientes de pago, confirmados o en curso.
-- Drizzle no modela restricciones de exclusión, por eso va en una migración a mano.
-- Si cambiás BLOCKING_STATUSES en src/lib/db/schema/appointments.ts, actualizá esto.
CREATE EXTENSION IF NOT EXISTS btree_gist;
--> statement-breakpoint
ALTER TABLE "appointments"
  ADD CONSTRAINT "appointments_no_overlap"
  EXCLUDE USING gist (
    "barber_id" WITH =,
    tstzrange("starts_at", "ends_at", '[)') WITH &&
  )
  WHERE ("status" IN ('pendiente_pago', 'confirmado', 'en_curso'));
--> statement-breakpoint
-- Un cliente no puede tener dos canjes de corte gratis activos a la vez.
CREATE UNIQUE INDEX "appointments_one_active_free_per_customer"
  ON "appointments" ("customer_id")
  WHERE "is_free" AND "status" IN ('confirmado', 'en_curso');
