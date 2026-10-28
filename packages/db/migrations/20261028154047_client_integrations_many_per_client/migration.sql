-- Some databases ran this change under an earlier migration name. IF EXISTS and IF NOT EXISTS let them skip it.
DROP INDEX IF EXISTS "client_integrations_client_id_workspace_id_key";--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "client_integrations_client_id_workspace_id_idx" ON "client_integrations" ("client_id","workspace_id");