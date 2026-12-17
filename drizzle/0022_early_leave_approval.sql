ALTER TABLE "early_leaves" ADD COLUMN "status" text DEFAULT 'approved' NOT NULL;--> statement-breakpoint
ALTER TABLE "early_leaves" ADD COLUMN "decided_at" timestamp with time zone;