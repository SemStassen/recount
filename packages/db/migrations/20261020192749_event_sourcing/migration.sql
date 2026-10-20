CREATE TABLE "event_sourcing_checkpoints" (
	"name" text PRIMARY KEY,
	"transaction_id" xid8 NOT NULL,
	"position" bigint NOT NULL,
	"updated_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "event_sourcing_command_receipts" (
	"command_id" text PRIMARY KEY,
	"stream_type" text NOT NULL,
	"stream_id" text NOT NULL,
	"version" integer NOT NULL,
	"recorded_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "event_sourcing_events" (
	"position" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "event_sourcing_events_position_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"transaction_id" xid8 DEFAULT pg_current_xact_id() NOT NULL,
	"stream_type" text NOT NULL,
	"stream_id" text NOT NULL,
	"version" integer NOT NULL,
	"event_type" text NOT NULL,
	"payload" jsonb NOT NULL,
	"metadata" jsonb NOT NULL,
	"command_id" text NOT NULL,
	"recorded_at" timestamp with time zone NOT NULL,
	CONSTRAINT "event_sourcing_events_stream_type_stream_id_version_key" UNIQUE("stream_type","stream_id","version")
);
--> statement-breakpoint
CREATE INDEX "event_sourcing_events_command_id_idx" ON "event_sourcing_events" ("command_id");--> statement-breakpoint
CREATE INDEX "event_sourcing_events_transaction_id_position_idx" ON "event_sourcing_events" ("transaction_id","position");--> statement-breakpoint
-- Gives each existing Time Entry a stream with one event that records its current state.
INSERT INTO "event_sourcing_events" ("stream_type", "stream_id", "version", "event_type", "payload", "metadata", "command_id", "recorded_at")
SELECT
	'TimeEntry',
	"id"::text,
	1,
	CASE WHEN "stopped_at" IS NULL THEN 'TimerStarted' ELSE 'TimeEntryRecorded' END,
	jsonb_strip_nulls(jsonb_build_object(
		'_tag', CASE WHEN "stopped_at" IS NULL THEN 'TimerStarted' ELSE 'TimeEntryRecorded' END,
		'timeEntryId', "id",
		'workspaceId', "workspace_id",
		'workspaceMemberId', "workspace_member_id",
		'startedAt', to_char("started_at" AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
		'stoppedAt', to_char("stopped_at" AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
	)) || jsonb_build_object('projectId', "project_id", 'activityId', "activity_id"),
	jsonb_build_object('backfilled', true),
	'backfill:' || "id",
	"created_at"
FROM "time_entries"
ORDER BY "created_at", "id";
