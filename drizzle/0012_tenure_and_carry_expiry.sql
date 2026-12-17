ALTER TABLE "leave_adjustments" ADD COLUMN "kind" text DEFAULT 'delta' NOT NULL;--> statement-breakpoint
ALTER TABLE "settings" ADD COLUMN "first_year_days" real DEFAULT 15 NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "start_date" date;--> statement-breakpoint
-- The 2026 rows were stored as "days left minus the default allowance". Turn them into exact opening balances,
-- so entering a start date later can't shift the balances people were given.
UPDATE "leave_adjustments" SET "kind" = 'opening', "days" = "days" + (SELECT "annual_days" FROM "settings" WHERE "id" = 1) WHERE "year" = 2026 AND "kind" = 'delta';
