ALTER TABLE "settings" ADD COLUMN "day_hours" real DEFAULT 8 NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "team" text;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "cc_id" integer;--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_cc_id_users_id_fk" FOREIGN KEY ("cc_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;