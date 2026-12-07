CREATE TABLE "owner_settings" (
	"id" integer PRIMARY KEY DEFAULT 1 NOT NULL,
	"world_name" text DEFAULT 'My World' NOT NULL,
	"time_zone" text DEFAULT 'UTC' NOT NULL,
	"theme" text DEFAULT 'archipelago' NOT NULL,
	"quests_per_day" integer DEFAULT 3 NOT NULL,
	"puzzle_cap_minutes" integer DEFAULT 15 NOT NULL,
	"setup_done" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "owner_settings_single_row" CHECK ("owner_settings"."id" = 1)
);
