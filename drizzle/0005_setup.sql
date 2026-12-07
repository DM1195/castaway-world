CREATE TABLE "projects" (
	"key" text PRIMARY KEY NOT NULL,
	"label" text NOT NULL,
	"archived" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "owner_settings" ADD COLUMN "avatar" jsonb;--> statement-breakpoint
ALTER TABLE "owner_settings" ADD COLUMN "api_key" text;