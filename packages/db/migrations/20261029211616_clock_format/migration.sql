CREATE TYPE "clock_format" AS ENUM('12h', '24h');--> statement-breakpoint
-- Existing rows get the 24-hour clock. New rows always set it, so the column keeps no default.
ALTER TABLE "user_preferences" ADD COLUMN "clock_format" "clock_format" NOT NULL DEFAULT '24h';--> statement-breakpoint
ALTER TABLE "user_preferences" ALTER COLUMN "clock_format" DROP DEFAULT;
