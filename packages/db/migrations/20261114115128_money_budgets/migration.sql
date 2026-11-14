CREATE TABLE "cost_rates" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"workspace_id" uuid NOT NULL,
	"workspace_member_id" uuid,
	"amount" numeric(12,2) NOT NULL,
	"created_at" timestamp(0) with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp(0) with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "cost_rates_workspace_id_workspace_member_id_key" UNIQUE NULLS NOT DISTINCT("workspace_id","workspace_member_id")
);
--> statement-breakpoint
CREATE TABLE "project_budgets" (
	"project_id" uuid PRIMARY KEY,
	"workspace_id" uuid NOT NULL,
	"amount" numeric(12,2) NOT NULL,
	"created_at" timestamp(0) with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp(0) with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "project_budgets_positive_amount_check" CHECK ("amount" > 0)
);
--> statement-breakpoint
CREATE TABLE "spends" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"workspace_id" uuid NOT NULL,
	"project_id" uuid,
	"workspace_member_id" uuid,
	"period_start" timestamp(0) with time zone NOT NULL,
	"period_end" timestamp(0) with time zone NOT NULL,
	"amount" numeric(12,2) NOT NULL,
	"vendor" text NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	"created_at" timestamp(0) with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp(0) with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "spends_one_target_check" CHECK (num_nonnulls("project_id", "workspace_member_id") = 1),
	CONSTRAINT "spends_valid_period_check" CHECK ("period_end" > "period_start"),
	CONSTRAINT "spends_non_negative_amount_check" CHECK ("amount" >= 0)
);
--> statement-breakpoint
CREATE INDEX "spends_workspace_id_period_start_idx" ON "spends" ("workspace_id","period_start");--> statement-breakpoint
ALTER TABLE "cost_rates" ADD CONSTRAINT "cost_rates_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "cost_rates" ADD CONSTRAINT "cost_rates_workspace_member_id_workspace_id_fkey" FOREIGN KEY ("workspace_member_id","workspace_id") REFERENCES "workspace_members"("id","workspace_id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "project_budgets" ADD CONSTRAINT "project_budgets_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "project_budgets" ADD CONSTRAINT "project_budgets_project_id_workspace_id_fkey" FOREIGN KEY ("project_id","workspace_id") REFERENCES "projects"("id","workspace_id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "spends" ADD CONSTRAINT "spends_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "spends" ADD CONSTRAINT "spends_project_id_workspace_id_fkey" FOREIGN KEY ("project_id","workspace_id") REFERENCES "projects"("id","workspace_id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "spends" ADD CONSTRAINT "spends_workspace_member_id_workspace_id_fkey" FOREIGN KEY ("workspace_member_id","workspace_id") REFERENCES "workspace_members"("id","workspace_id") ON DELETE RESTRICT;