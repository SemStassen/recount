ALTER TABLE "hourly_rates" DROP CONSTRAINT "hourly_rates_workspace_id_project_id_client_id_key";--> statement-breakpoint
ALTER TABLE "hourly_rates" ADD COLUMN "effective_from" date;--> statement-breakpoint
ALTER TABLE "hourly_rates" ALTER COLUMN "amount" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "hourly_rates" ADD CONSTRAINT "hourly_rates_target_effective_from_key" UNIQUE NULLS NOT DISTINCT("workspace_id","project_id","client_id","effective_from");--> statement-breakpoint
ALTER TABLE "hourly_rates" ADD CONSTRAINT "hourly_rates_effective_from_required_when_cleared_check" CHECK ("amount" is not null or "effective_from" is not null);--> statement-breakpoint
ALTER TABLE "hourly_rates" DROP CONSTRAINT "hourly_rates_one_target_check", ADD CONSTRAINT "hourly_rates_one_target_check" CHECK (num_nonnulls("project_id", "client_id") = 1);