-- Prompt 12: the story engine replaces the five resources, daily quests and the Observatory's insight.
DROP TABLE "quests";--> statement-breakpoint
ALTER TABLE "owner_settings" DROP COLUMN "quests_per_day";--> statement-breakpoint
ALTER TABLE "owner_settings" DROP COLUMN "puzzle_cap_minutes";--> statement-breakpoint
ALTER TABLE "owner_settings" DROP COLUMN "reward_overrides";--> statement-breakpoint
ALTER TABLE "owner_settings" ADD COLUMN "size_overrides" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "weight" text DEFAULT 'normal' NOT NULL;--> statement-breakpoint
ALTER TABLE "events" ALTER COLUMN "project" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "tasks" DROP COLUMN "quest_skips";--> statement-breakpoint
ALTER TABLE "tasks" ADD COLUMN "size" text DEFAULT 'medium' NOT NULL;--> statement-breakpoint
ALTER TABLE "tasks" ALTER COLUMN "size" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "tasks" ADD COLUMN "sized_by" text DEFAULT 'rules' NOT NULL;--> statement-breakpoint
ALTER TABLE "tasks" ALTER COLUMN "sized_by" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "tasks" ADD COLUMN "shown_at" timestamp with time zone;--> statement-breakpoint
UPDATE "tasks" SET "shown_at" = "created_at";--> statement-breakpoint
ALTER TABLE "tasks" ALTER COLUMN "shown_at" SET NOT NULL;--> statement-breakpoint
DROP INDEX "spending_one_building";--> statement-breakpoint
-- Old rows spent the five resources, which no longer exist (no live data existed when this ran). TRUNCATE skips
-- the row trigger that keeps spending append-only.
TRUNCATE "spending";--> statement-breakpoint
ALTER TABLE "spending" DROP COLUMN "resource";--> statement-breakpoint
ALTER TABLE "spending" DROP COLUMN "project";--> statement-breakpoint
ALTER TABLE "spending" ADD COLUMN "good" text NOT NULL;--> statement-breakpoint
ALTER TABLE "attempts" DROP COLUMN "insight";--> statement-breakpoint
CREATE TABLE "habits" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"size" text NOT NULL,
	"archived" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
