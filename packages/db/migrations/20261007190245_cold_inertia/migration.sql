CREATE TABLE "project_integrations" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"workspace_id" uuid NOT NULL,
	"project_id" uuid NOT NULL,
	"provider" text NOT NULL,
	"external_scope_id" text NOT NULL,
	"external_project_id" text NOT NULL,
	"created_at" timestamp(0) with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp(0) with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "projects" ALTER COLUMN "is_billable" SET DEFAULT true;--> statement-breakpoint
CREATE UNIQUE INDEX "project_integrations_project_id_workspace_id_key" ON "project_integrations" ("project_id","workspace_id");--> statement-breakpoint
CREATE UNIQUE INDEX "project_integrations_workspace_id_provider_external_scope_id_external_project_id_key" ON "project_integrations" ("workspace_id","provider","external_scope_id","external_project_id");--> statement-breakpoint
ALTER TABLE "project_integrations" ADD CONSTRAINT "project_integrations_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "project_integrations" ADD CONSTRAINT "project_integrations_project_id_workspace_id_fkey" FOREIGN KEY ("project_id","workspace_id") REFERENCES "projects"("id","workspace_id") ON DELETE CASCADE;