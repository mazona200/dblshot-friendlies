CREATE TABLE "equipment" (
	"id" serial PRIMARY KEY NOT NULL,
	"kind" text NOT NULL,
	"name" text NOT NULL,
	"serial" text,
	"note" text,
	"holder_id" integer,
	"holder_name" text,
	"given_on" date,
	"must_return" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "handbook_topics" (
	"id" serial PRIMARY KEY NOT NULL,
	"title" text NOT NULL,
	"body" text NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "letters" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" integer NOT NULL,
	"addressed_to" text,
	"note" text,
	"status" text DEFAULT 'pending' NOT NULL,
	"comment" text,
	"decided_by" integer,
	"decided_at" timestamp with time zone,
	"content" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "settings" ADD COLUMN "company_name" text;--> statement-breakpoint
ALTER TABLE "settings" ADD COLUMN "company_address" text;--> statement-breakpoint
ALTER TABLE "settings" ADD COLUMN "company_contact" text;--> statement-breakpoint
ALTER TABLE "equipment" ADD CONSTRAINT "equipment_holder_id_users_id_fk" FOREIGN KEY ("holder_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "letters" ADD CONSTRAINT "letters_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "letters" ADD CONSTRAINT "letters_decided_by_users_id_fk" FOREIGN KEY ("decided_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "equipment_holder_idx" ON "equipment" USING btree ("holder_id");--> statement-breakpoint
CREATE INDEX "letters_user_idx" ON "letters" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "letters_status_idx" ON "letters" USING btree ("status");