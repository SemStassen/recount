ALTER TABLE "command_log" RENAME COLUMN "input" TO "command";--> statement-breakpoint
UPDATE "command_log" SET "command" = jsonb_build_object('_tag', "tag") || "command";
