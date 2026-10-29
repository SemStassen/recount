CREATE TABLE "billing_settings" (
	"workspace_id" uuid PRIMARY KEY,
	"currency" text NOT NULL,
	"created_at" timestamp(0) with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp(0) with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "hourly_rates" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"workspace_id" uuid NOT NULL,
	"project_id" uuid,
	"workspace_member_id" uuid,
	"amount" numeric(12,2) NOT NULL,
	"created_at" timestamp(0) with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp(0) with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "hourly_rates_target_key" UNIQUE NULLS NOT DISTINCT("workspace_id","project_id","workspace_member_id"),
	CONSTRAINT "hourly_rates_one_target_check" CHECK (num_nonnulls("project_id", "workspace_member_id") <= 1)
);
--> statement-breakpoint
ALTER TABLE "billing_settings" ADD CONSTRAINT "billing_settings_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "hourly_rates" ADD CONSTRAINT "hourly_rates_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "hourly_rates" ADD CONSTRAINT "hourly_rates_project_id_workspace_id_fkey" FOREIGN KEY ("project_id","workspace_id") REFERENCES "projects"("id","workspace_id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "hourly_rates" ADD CONSTRAINT "hourly_rates_workspace_member_id_workspace_id_fkey" FOREIGN KEY ("workspace_member_id","workspace_id") REFERENCES "workspace_members"("id","workspace_id") ON DELETE CASCADE;--> statement-breakpoint
INSERT INTO "billing_settings" ("workspace_id", "currency") SELECT "id", 'EUR' FROM "workspaces";