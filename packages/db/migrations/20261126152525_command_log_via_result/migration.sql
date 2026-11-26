DELETE FROM "command_log";--> statement-breakpoint
ALTER TABLE "command_log" ADD COLUMN "via" jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "command_log" ADD COLUMN "result" jsonb;