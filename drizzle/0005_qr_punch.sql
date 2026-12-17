ALTER TABLE "settings" ADD COLUMN "kiosk_key" text;--> statement-breakpoint
ALTER TABLE "settings" ADD COLUMN "kiosk_secret" text;--> statement-breakpoint
ALTER TABLE "settings" ADD COLUMN "require_qr" boolean DEFAULT false NOT NULL;