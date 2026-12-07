CREATE TABLE "lesson_runs" (
	"id" text PRIMARY KEY NOT NULL,
	"type" text NOT NULL,
	"lesson" text NOT NULL,
	"difficulty" integer NOT NULL,
	"started_at" timestamp with time zone NOT NULL,
	"finished_at" timestamp with time zone
);
