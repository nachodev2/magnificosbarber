ALTER TABLE "barbers" ADD COLUMN "email" text;--> statement-breakpoint
ALTER TABLE "customers" ADD COLUMN "email" text;--> statement-breakpoint
ALTER TABLE "otp_codes" ADD COLUMN "email" text;--> statement-breakpoint
ALTER TABLE "otp_codes" ADD COLUMN "name" text;--> statement-breakpoint
ALTER TABLE "notifications" ADD COLUMN "to_address" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "notifications" ADD COLUMN "subject" text DEFAULT '' NOT NULL;