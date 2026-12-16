-- La seña pasa de monto fijo a porcentaje del precio final (con descuento, si tiene).
ALTER TABLE "services" ADD COLUMN "deposit_percent" smallint DEFAULT 0 NOT NULL;--> statement-breakpoint
UPDATE "services" SET "deposit_percent" = CASE WHEN "price_ars" > 0 THEN LEAST(100, ROUND("deposit_ars" * 100.0 / "price_ars"))::smallint ELSE 0 END;--> statement-breakpoint
ALTER TABLE "services" DROP CONSTRAINT "services_deposit_range";--> statement-breakpoint
ALTER TABLE "services" DROP COLUMN "deposit_ars";--> statement-breakpoint
ALTER TABLE "services" ADD CONSTRAINT "services_deposit_percent_range" CHECK ("services"."deposit_percent" >= 0 AND "services"."deposit_percent" <= 100);
