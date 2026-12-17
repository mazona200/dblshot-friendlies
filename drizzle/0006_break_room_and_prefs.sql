CREATE TABLE "game_scores" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" integer NOT NULL,
	"game" text NOT NULL,
	"score" integer NOT NULL,
	"points" integer NOT NULL,
	"played_on" date NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "hunt_finds" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" integer NOT NULL,
	"item_id" integer NOT NULL,
	"round" integer NOT NULL,
	"points" integer NOT NULL,
	"found_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "hunt_items" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"clue" text NOT NULL,
	"points" integer DEFAULT 10 NOT NULL,
	"code" text NOT NULL,
	"round" integer DEFAULT 1 NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "hunt_items_code_unique" UNIQUE("code")
);
--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "prefs" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "game_scores" ADD CONSTRAINT "game_scores_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hunt_finds" ADD CONSTRAINT "hunt_finds_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hunt_finds" ADD CONSTRAINT "hunt_finds_item_id_hunt_items_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."hunt_items"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "game_user_day_idx" ON "game_scores" USING btree ("user_id","played_on");--> statement-breakpoint
CREATE UNIQUE INDEX "hunt_find_once" ON "hunt_finds" USING btree ("user_id","item_id","round");