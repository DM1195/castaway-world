CREATE TABLE "seen" (
	"key" text PRIMARY KEY NOT NULL,
	"value" jsonb NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "owner_settings" ADD COLUMN "time_zones" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "owner_settings" ADD COLUMN "carried_at" timestamp with time zone;--> statement-breakpoint
-- Stamp every stored piece of work with the size it counts at (28b, C6): a task_done with its task's size, a
-- fixed-size type with the owner's override or its default (engine/sizing.ts TYPE_SIZES as of 28b). habit_done
-- already carries its size. Events are append-only (0002); this one-time stamp of history lifts that for itself.
ALTER TABLE "events" DISABLE TRIGGER "events_append_only";--> statement-breakpoint
UPDATE "events" SET "meta" = "events"."meta" || jsonb_build_object('size', "tasks"."size") FROM "tasks" WHERE "events"."type" = 'task_done' AND "tasks"."source" = "events"."source" AND "tasks"."external_id" = "events"."meta"->>'taskId';--> statement-breakpoint
UPDATE "events" SET "meta" = coalesce("meta", '{}'::jsonb) || jsonb_build_object('size', coalesce((SELECT "size_overrides"->>"events"."type" FROM "owner_settings" WHERE "id" = 1), CASE "type" WHEN 'outreach_sent' THEN 'small' WHEN 'post_published' THEN 'medium' WHEN 'learning_done' THEN 'medium' WHEN 'interview_practice' THEN 'medium' WHEN 'article_written' THEN 'big' WHEN 'shipped' THEN 'big' WHEN 'sale_or_client' THEN 'big' END)) WHERE "type" IN ('outreach_sent', 'post_published', 'learning_done', 'interview_practice', 'article_written', 'shipped', 'sale_or_client');--> statement-breakpoint
ALTER TABLE "events" ENABLE TRIGGER "events_append_only";
