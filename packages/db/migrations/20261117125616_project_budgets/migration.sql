CREATE TABLE "project_budgets" (
	"project_id" uuid PRIMARY KEY,
	"workspace_id" uuid NOT NULL,
	"amount" numeric(15,2) NOT NULL,
	"created_at" timestamp(0) with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp(0) with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "project_budgets_positive_amount_check" CHECK ("amount" > 0)
);
--> statement-breakpoint
ALTER TABLE "hourly_rates" ALTER COLUMN "amount" SET DATA TYPE numeric(15,2) USING "amount"::numeric(15,2);--> statement-breakpoint
ALTER TABLE "project_budgets" ADD CONSTRAINT "project_budgets_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "project_budgets" ADD CONSTRAINT "project_budgets_project_id_workspace_id_fkey" FOREIGN KEY ("project_id","workspace_id") REFERENCES "projects"("id","workspace_id") ON DELETE CASCADE;