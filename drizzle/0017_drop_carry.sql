DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM "owner_settings" WHERE "carried_at" IS NULL) THEN
    RAISE EXCEPTION 'This world has not carried its story yet. Open it once on the version before this one, then update.';
  END IF;
END $$;
--> statement-breakpoint
ALTER TABLE "owner_settings" DROP COLUMN "stars_from";--> statement-breakpoint
ALTER TABLE "owner_settings" DROP COLUMN "carried_at";
