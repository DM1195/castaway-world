ALTER TABLE "owner_settings" RENAME COLUMN "world_name" TO "player_name";--> statement-breakpoint
ALTER TABLE "owner_settings" ALTER COLUMN "player_name" SET DEFAULT '';--> statement-breakpoint
UPDATE "owner_settings" SET "player_name" = '' WHERE "player_name" = 'My World';--> statement-breakpoint
ALTER TABLE "owner_settings" ADD COLUMN "companion_type" text DEFAULT 'dog' NOT NULL;
