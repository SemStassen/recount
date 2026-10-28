-- IF EXISTS: databases that ran this change under its earlier migration name already have it.
DROP INDEX IF EXISTS "client_integrations_client_id_workspace_id_key";--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "client_integrations_client_id_workspace_id_idx" ON "client_integrations" ("client_id","workspace_id");