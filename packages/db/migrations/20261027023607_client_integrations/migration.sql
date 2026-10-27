CREATE TABLE "client_integrations" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"workspace_id" uuid NOT NULL,
	"client_id" uuid NOT NULL,
	"provider" text NOT NULL,
	"external_scope_id" text NOT NULL,
	"external_client_id" text NOT NULL,
	"created_at" timestamp(0) with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp(0) with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "client_integrations_client_id_workspace_id_key" ON "client_integrations" ("client_id","workspace_id");--> statement-breakpoint
CREATE UNIQUE INDEX "client_integrations_workspace_source_key" ON "client_integrations" ("workspace_id","provider","external_scope_id","external_client_id");--> statement-breakpoint
ALTER TABLE "client_integrations" ADD CONSTRAINT "client_integrations_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "client_integrations" ADD CONSTRAINT "client_integrations_client_id_workspace_id_fkey" FOREIGN KEY ("client_id","workspace_id") REFERENCES "clients"("id","workspace_id") ON DELETE CASCADE;