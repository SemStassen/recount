CREATE TABLE "idempotent_responses" (
	"workspace_id" uuid NOT NULL,
	"idempotency_key" uuid NOT NULL,
	"workspace_member_id" uuid NOT NULL,
	"operation" text NOT NULL,
	"response_version" smallint DEFAULT 1 NOT NULL,
	"response" jsonb,
	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp(3) with time zone NOT NULL,
	CONSTRAINT "idempotent_responses_pkey" PRIMARY KEY("workspace_id","idempotency_key")
);
--> statement-breakpoint
DROP TABLE "command_log";--> statement-breakpoint
CREATE INDEX "idempotent_responses_expires_at_idx" ON "idempotent_responses" ("expires_at");--> statement-breakpoint
ALTER TABLE "idempotent_responses" ADD CONSTRAINT "idempotent_responses_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "idempotent_responses" ADD CONSTRAINT "idempotent_responses_workspace_member_id_workspace_id_fkey" FOREIGN KEY ("workspace_member_id","workspace_id") REFERENCES "workspace_members"("id","workspace_id") ON DELETE CASCADE;