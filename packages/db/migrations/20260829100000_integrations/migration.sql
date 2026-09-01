CREATE TABLE "integrations" (
  "id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
  "workspace_id" uuid NOT NULL,
  "provider" text NOT NULL,
  "external_account_id" text NOT NULL,
  "created_at" timestamp (0) with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp (0) with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "integrations_workspace_id_fkey"
    FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE CASCADE
);--> statement-breakpoint
CREATE UNIQUE INDEX "integrations_id_workspace_id_key" ON "integrations" ("id", "workspace_id");--> statement-breakpoint

CREATE TABLE "integration_credentials" (
  "id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
  "workspace_id" uuid NOT NULL,
  "integration_id" uuid NOT NULL,
  "encrypted_payload" text NOT NULL,
  "key_version" integer NOT NULL,
  "created_at" timestamp (0) with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp (0) with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "integration_credentials_workspace_id_fkey"
    FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE CASCADE,
  CONSTRAINT "integration_credentials_integration_id_workspace_id_fkey"
    FOREIGN KEY ("integration_id", "workspace_id") REFERENCES "public"."integrations"("id", "workspace_id") ON DELETE CASCADE
);--> statement-breakpoint
CREATE UNIQUE INDEX "integration_credentials_integration_id_workspace_id_key" ON "integration_credentials" ("integration_id", "workspace_id");--> statement-breakpoint

CREATE TABLE "project_integrations" (
  "id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
  "workspace_id" uuid NOT NULL,
  "project_id" uuid NOT NULL,
  "integration_id" uuid NOT NULL,
  "external_project_id" text NOT NULL,
  "created_at" timestamp (0) with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp (0) with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "project_integrations_workspace_id_fkey"
    FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE CASCADE,
  CONSTRAINT "project_integrations_project_id_workspace_id_fkey"
    FOREIGN KEY ("project_id", "workspace_id") REFERENCES "public"."projects"("id", "workspace_id") ON DELETE CASCADE,
  CONSTRAINT "project_integrations_integration_id_workspace_id_fkey"
    FOREIGN KEY ("integration_id", "workspace_id") REFERENCES "public"."integrations"("id", "workspace_id") ON DELETE CASCADE
);--> statement-breakpoint
CREATE UNIQUE INDEX "project_integrations_integration_id_external_project_id_key" ON "project_integrations" ("integration_id", "external_project_id");
