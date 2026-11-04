ALTER TABLE "client_integrations" RENAME TO "client_links";--> statement-breakpoint
ALTER TABLE "project_integrations" RENAME TO "project_links";--> statement-breakpoint
ALTER INDEX "client_integrations_client_id_workspace_id_idx" RENAME TO "client_links_client_id_workspace_id_idx";--> statement-breakpoint
ALTER INDEX "client_integrations_workspace_source_key" RENAME TO "client_links_workspace_source_key";--> statement-breakpoint
ALTER INDEX "project_integrations_project_id_workspace_id_key" RENAME TO "project_links_project_id_workspace_id_key";--> statement-breakpoint
ALTER INDEX "project_integrations_workspace_source_key" RENAME TO "project_links_workspace_source_key";--> statement-breakpoint
ALTER TABLE "client_links" RENAME CONSTRAINT "client_integrations_workspace_id_fkey" TO "client_links_workspace_id_fkey";--> statement-breakpoint
ALTER TABLE "client_links" RENAME CONSTRAINT "client_integrations_client_id_workspace_id_fkey" TO "client_links_client_id_workspace_id_fkey";--> statement-breakpoint
ALTER TABLE "project_links" RENAME CONSTRAINT "project_integrations_workspace_id_fkey" TO "project_links_workspace_id_fkey";--> statement-breakpoint
ALTER TABLE "project_links" RENAME CONSTRAINT "project_integrations_project_id_workspace_id_fkey" TO "project_links_project_id_workspace_id_fkey";--> statement-breakpoint
ALTER TABLE "client_links" RENAME CONSTRAINT "client_integrations_pkey" TO "client_links_pkey";--> statement-breakpoint
ALTER TABLE "project_links" RENAME CONSTRAINT "project_integrations_pkey" TO "project_links_pkey";