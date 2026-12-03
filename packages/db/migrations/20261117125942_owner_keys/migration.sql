DROP INDEX "integration_credentials_integration_id_workspace_id_key";--> statement-breakpoint
DROP INDEX "project_links_project_id_workspace_id_key";--> statement-breakpoint
ALTER TABLE "integration_credentials" DROP COLUMN "id";--> statement-breakpoint
ALTER TABLE "project_links" DROP COLUMN "id";--> statement-breakpoint
ALTER TABLE "integration_credentials" ADD PRIMARY KEY ("integration_id");--> statement-breakpoint
ALTER TABLE "project_links" ADD PRIMARY KEY ("project_id");