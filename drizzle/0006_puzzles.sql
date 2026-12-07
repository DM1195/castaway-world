CREATE TABLE "attempts" (
	"id" text PRIMARY KEY NOT NULL,
	"type" text NOT NULL,
	"day" text NOT NULL,
	"difficulty" integer NOT NULL,
	"seed" integer NOT NULL,
	"item_id" text,
	"topic" text,
	"from_work" boolean NOT NULL,
	"question" jsonb NOT NULL,
	"solution" jsonb NOT NULL,
	"answer" jsonb,
	"score" double precision,
	"correct" boolean,
	"detail" jsonb,
	"insight" integer DEFAULT 0 NOT NULL,
	"seconds" integer,
	"quality" double precision,
	"quality_note" text,
	"started_at" timestamp with time zone NOT NULL,
	"finished_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "puzzle_items" (
	"id" text PRIMARY KEY NOT NULL,
	"type" text NOT NULL,
	"topic" text NOT NULL,
	"difficulty" integer NOT NULL,
	"source" text NOT NULL,
	"data" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "training_plans" (
	"day" text PRIMARY KEY NOT NULL,
	"plan" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "owner_settings" ADD COLUMN "puzzles_off" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "description" text DEFAULT '' NOT NULL;--> statement-breakpoint
CREATE INDEX "attempts_day" ON "attempts" USING btree ("day");--> statement-breakpoint
CREATE INDEX "attempts_type_started_at" ON "attempts" USING btree ("type","started_at");