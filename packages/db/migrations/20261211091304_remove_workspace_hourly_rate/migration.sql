DELETE FROM "hourly_rates" WHERE "project_id" IS NULL AND "client_id" IS NULL;
--> statement-breakpoint
ALTER TABLE "hourly_rates" DROP CONSTRAINT "hourly_rates_one_target_check", ADD CONSTRAINT "hourly_rates_one_target_check" CHECK (num_nonnulls("project_id", "client_id") = 1);
