ALTER TABLE "customers" ADD COLUMN "number" serial NOT NULL;--> statement-breakpoint
-- Los clientes que ya existían se numeran por antigüedad (1 = el primero).
UPDATE "customers" AS c SET "number" = r.n FROM (SELECT "id", row_number() OVER (ORDER BY "created_at", "id") AS n FROM "customers") AS r WHERE c."id" = r."id";--> statement-breakpoint
SELECT setval(pg_get_serial_sequence('customers', 'number'), GREATEST((SELECT max("number") FROM "customers"), 1), (SELECT count(*) > 0 FROM "customers"));--> statement-breakpoint
ALTER TABLE "customers" ADD CONSTRAINT "customers_number_unique" UNIQUE("number");
