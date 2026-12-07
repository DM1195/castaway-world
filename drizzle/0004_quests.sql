CREATE TABLE "quests" (
	"id" text PRIMARY KEY NOT NULL,
	"day" text NOT NULL,
	"slot" integer NOT NULL,
	"task_id" text NOT NULL,
	"avoided" boolean NOT NULL,
	"settled" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "quests_day_task" ON "quests" USING btree ("day","task_id");