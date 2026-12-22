DROP INDEX "early_leaves_user_day";--> statement-breakpoint
ALTER TABLE "early_leaves" ADD COLUMN "kind" text DEFAULT 'early' NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "early_leaves_user_day_kind" ON "early_leaves" USING btree ("user_id","work_date","kind");