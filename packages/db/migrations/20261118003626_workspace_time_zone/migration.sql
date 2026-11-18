ALTER TABLE "workspaces" ADD COLUMN "time_zone" text DEFAULT 'UTC' NOT NULL;--> statement-breakpoint
ALTER TABLE "workspaces" ALTER COLUMN "time_zone" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "spends" ADD COLUMN "period_first_day" date;--> statement-breakpoint
ALTER TABLE "spends" ADD COLUMN "period_last_day" date;--> statement-breakpoint
UPDATE "spends" SET "period_first_day" = ("period_start" AT TIME ZONE 'UTC')::date, "period_last_day" = (("period_end" - interval '1 millisecond') AT TIME ZONE 'UTC')::date;--> statement-breakpoint
ALTER TABLE "spends" ALTER COLUMN "period_first_day" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "spends" ALTER COLUMN "period_last_day" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "spends" DROP CONSTRAINT "spends_valid_period_check";--> statement-breakpoint
DROP INDEX "spends_workspace_id_period_start_idx";--> statement-breakpoint
ALTER TABLE "spends" DROP COLUMN "period_start";--> statement-breakpoint
ALTER TABLE "spends" DROP COLUMN "period_end";--> statement-breakpoint
CREATE INDEX "spends_workspace_id_period_first_day_idx" ON "spends" ("workspace_id","period_first_day");--> statement-breakpoint
ALTER TABLE "spends" ADD CONSTRAINT "spends_valid_period_check" CHECK ("period_last_day" >= "period_first_day");
