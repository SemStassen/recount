CREATE TABLE "history_entries" (
	"position" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "history_entries_position_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"workspace_id" uuid NOT NULL,
	"workspace_member_id" uuid,
	"entity_type" text NOT NULL,
	"entity_id" uuid NOT NULL,
	"change" jsonb NOT NULL,
	"occurred_at" timestamp(3) with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "history_entries_entity_type_entity_id_position_idx" ON "history_entries" ("entity_type","entity_id","position");--> statement-breakpoint
ALTER TABLE "history_entries" ADD CONSTRAINT "history_entries_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "history_entries" ADD CONSTRAINT "history_entries_workspace_member_id_workspace_id_fkey" FOREIGN KEY ("workspace_member_id","workspace_id") REFERENCES "workspace_members"("id","workspace_id");
--> statement-breakpoint
-- Starts each existing Time Entry's history with one change that records its current state.
INSERT INTO "history_entries" ("workspace_id", "entity_type", "entity_id", "change", "occurred_at")
SELECT
	"workspace_id",
	'TimeEntry',
	"id",
	jsonb_strip_nulls(jsonb_build_object(
		'_tag', CASE WHEN "stopped_at" IS NULL THEN 'TimerStarted' ELSE 'TimeEntryRecorded' END,
		'startedAt', to_char("started_at" AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
		'stoppedAt', to_char("stopped_at" AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
	)) || jsonb_build_object('projectId', "project_id", 'activityId', "activity_id"),
	"created_at"
FROM "time_entries"
ORDER BY "created_at", "id";
