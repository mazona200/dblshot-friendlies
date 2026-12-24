DROP INDEX "early_leaves_user_day_kind";--> statement-breakpoint
ALTER TABLE "early_leaves" ADD COLUMN "cancelled_at" timestamp with time zone;--> statement-breakpoint
CREATE UNIQUE INDEX "early_leaves_live" ON "early_leaves" USING btree ("user_id","work_date","kind") WHERE status in ('pending', 'approved');--> statement-breakpoint
CREATE INDEX "early_leaves_user_day" ON "early_leaves" USING btree ("user_id","work_date");