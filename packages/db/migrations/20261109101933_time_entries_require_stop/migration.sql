DROP INDEX "time_entries_one_running_per_member_idx";--> statement-breakpoint
-- A Timer left running from before its removal keeps its row as a zero-length entry.
UPDATE "time_entries" SET "stopped_at" = "started_at" WHERE "stopped_at" IS NULL;--> statement-breakpoint
ALTER TABLE "time_entries" ALTER COLUMN "stopped_at" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "time_entries" DROP CONSTRAINT "time_entries_valid_range_check", ADD CONSTRAINT "time_entries_valid_range_check" CHECK ("stopped_at" >= "started_at");