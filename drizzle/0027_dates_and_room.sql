CREATE TABLE "document_dates" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" integer NOT NULL,
	"kind" text NOT NULL,
	"ends_on" date NOT NULL,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "room_bookings" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" integer NOT NULL,
	"date" date NOT NULL,
	"start_min" integer NOT NULL,
	"end_min" integer NOT NULL,
	"title" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "document_dates" ADD CONSTRAINT "document_dates_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "room_bookings" ADD CONSTRAINT "room_bookings_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "document_dates_ends_idx" ON "document_dates" USING btree ("ends_on");--> statement-breakpoint
CREATE INDEX "room_bookings_date_idx" ON "room_bookings" USING btree ("date");--> statement-breakpoint
ALTER TABLE "room_bookings" ADD CONSTRAINT "room_no_overlap" EXCLUDE USING gist (int4range(("date" - DATE '2020-01-01') * 1440 + "start_min", ("date" - DATE '2020-01-01') * 1440 + "end_min") WITH &&);
