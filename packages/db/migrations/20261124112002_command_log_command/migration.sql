ALTER TABLE "command_log" RENAME COLUMN "input" TO "command";--> statement-breakpoint
UPDATE "command_log" SET "command" = jsonb_build_object('_tag', "tag") || "command";--> statement-breakpoint
UPDATE "command_log" SET "command" = ("command" - 'id') || jsonb_build_object(CASE split_part("tag", '/', 1) WHEN 'activity' THEN 'activityId' WHEN 'client' THEN 'clientId' WHEN 'project' THEN 'projectId' WHEN 'spend' THEN 'spendId' WHEN 'time-entry' THEN 'timeEntryId' END, "command"->'id') WHERE "command" ? 'id';
