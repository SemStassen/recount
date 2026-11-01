CREATE TABLE "command_log" (
	"seq" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "command_log_seq_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"workspace_id" uuid NOT NULL,
	"command_id" uuid NOT NULL,
	"workspace_member_id" uuid NOT NULL,
	"tag" text NOT NULL,
	"input" jsonb NOT NULL,
	"applied_at" timestamp(3) with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "command_log_workspace_id_command_id_key" ON "command_log" ("workspace_id","command_id");--> statement-breakpoint
ALTER TABLE "command_log" ADD CONSTRAINT "command_log_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "command_log" ADD CONSTRAINT "command_log_workspace_member_id_workspace_id_fkey" FOREIGN KEY ("workspace_member_id","workspace_id") REFERENCES "workspace_members"("id","workspace_id") ON DELETE RESTRICT;