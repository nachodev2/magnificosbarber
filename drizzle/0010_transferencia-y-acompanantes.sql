CREATE TYPE "public"."payment_method" AS ENUM('mercado_pago', 'transferencia');--> statement-breakpoint
CREATE TYPE "public"."notification_channel" AS ENUM('mail', 'whatsapp');--> statement-breakpoint
ALTER TYPE "public"."notification_kind" ADD VALUE 'barbero_transferencia';--> statement-breakpoint
ALTER TABLE "appointments" DROP CONSTRAINT "appointments_single_reward";--> statement-breakpoint
ALTER TABLE "appointments" ADD COLUMN "reward_text" text;--> statement-breakpoint
ALTER TABLE "appointments" ADD COLUMN "group_id" uuid;--> statement-breakpoint
ALTER TABLE "appointments" ADD COLUMN "guest_number" smallint DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "method" "payment_method" DEFAULT 'mercado_pago' NOT NULL;--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "cents_off" smallint DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "reported_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "confirmed_by" text;--> statement-breakpoint
ALTER TABLE "notifications" ADD COLUMN "channel" "notification_channel" DEFAULT 'mail' NOT NULL;--> statement-breakpoint
ALTER TABLE "notifications" ADD COLUMN "template_params" jsonb;--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_confirmed_by_admin_users_id_fk" FOREIGN KEY ("confirmed_by") REFERENCES "public"."admin_users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "appointments_group_idx" ON "appointments" USING btree ("group_id");--> statement-breakpoint
CREATE UNIQUE INDEX "appointments_one_active_gift_per_customer" ON "appointments" USING btree ("customer_id") WHERE "appointments"."reward_text" IS NOT NULL AND "appointments"."status" IN ('pendiente_pago', 'confirmado', 'en_curso');--> statement-breakpoint
CREATE INDEX "payments_transfer_pending_idx" ON "payments" USING btree ("created_at") WHERE "payments"."method" = 'transferencia' AND "payments"."status" = 'pending';--> statement-breakpoint
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_guest_no_reward" CHECK ("appointments"."guest_number" = 0 OR (NOT "appointments"."is_free" AND "appointments"."discount_percent" = 0 AND "appointments"."reward_text" IS NULL));--> statement-breakpoint
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_single_reward" CHECK (("appointments"."is_free")::int + ("appointments"."discount_percent" > 0)::int + ("appointments"."reward_text" IS NOT NULL)::int <= 1);