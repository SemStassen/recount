CREATE TYPE "time_entry_history_kind" AS ENUM('created', 'updated', 'deleted');--> statement-breakpoint
CREATE TABLE "time_entry_history" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"workspace_id" uuid NOT NULL,
	"time_entry_id" uuid NOT NULL,
	"workspace_member_id" uuid,
	"kind" "time_entry_history_kind" NOT NULL,
	"from_project_id" uuid,
	"to_project_id" uuid,
	"from_activity_id" uuid,
	"to_activity_id" uuid,
	"from_started_at" timestamp(0) with time zone,
	"to_started_at" timestamp(0) with time zone,
	"from_stopped_at" timestamp(0) with time zone,
	"to_stopped_at" timestamp(0) with time zone,
	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "time_entry_history_time_entry_id_created_at_idx" ON "time_entry_history" ("time_entry_id","created_at");--> statement-breakpoint
ALTER TABLE "time_entry_history" ADD CONSTRAINT "time_entry_history_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "time_entry_history" ADD CONSTRAINT "time_entry_history_workspace_member_id_workspace_id_fkey" FOREIGN KEY ("workspace_member_id","workspace_id") REFERENCES "workspace_members"("id","workspace_id");--> statement-breakpoint
-- Starts each existing Time Entry's history with one imported row recording its current state.
INSERT INTO "time_entry_history" ("workspace_id", "time_entry_id", "kind", "to_project_id", "to_activity_id", "to_started_at", "to_stopped_at", "created_at")
SELECT "workspace_id", "id", 'created', "project_id", "activity_id", "started_at", "stopped_at", "created_at"
FROM "time_entries";
