DO $$ BEGIN IF EXISTS (SELECT 1 FROM "spending") THEN RAISE EXCEPTION 'spending has rows: stop and ask before dropping it'; END IF; END $$;--> statement-breakpoint
DROP TABLE "spending";
