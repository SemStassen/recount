CREATE TYPE "project_budget_renewal" AS ENUM('never', 'monthly');--> statement-breakpoint
-- Existing Project Budgets are one total. New rows always set the renewal, so the column keeps no default.
ALTER TABLE "project_budgets" ADD COLUMN "renewal" "project_budget_renewal" NOT NULL DEFAULT 'never';--> statement-breakpoint
ALTER TABLE "project_budgets" ALTER COLUMN "renewal" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "project_budgets" ADD COLUMN "retainer_first_day" date;--> statement-breakpoint
ALTER TABLE "project_budgets" ADD CONSTRAINT "project_budgets_retainer_first_day_when_renewing_check" CHECK (("renewal" = 'never') = ("retainer_first_day" is null));--> statement-breakpoint
ALTER TABLE "project_budgets" ADD CONSTRAINT "project_budgets_retainer_first_day_of_month_check" CHECK (extract(day from "retainer_first_day") = 1);