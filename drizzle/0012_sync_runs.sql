-- The coach became the daily sync (Prompt 18): its plans move into sync_runs, one row per owner-local day, and the
-- items it posted are marked "sync".
CREATE TABLE "sync_runs" (
	"day" text PRIMARY KEY NOT NULL,
	"output" jsonb NOT NULL,
	"dropped" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
INSERT INTO "sync_runs" ("day", "output", "created_at") SELECT "day", jsonb_build_object('plan', "plan"), "created_at" FROM "training_plans";
--> statement-breakpoint
DROP TABLE "training_plans";
--> statement-breakpoint
UPDATE "puzzle_items" SET "source" = 'sync' WHERE "source" = 'coach';
