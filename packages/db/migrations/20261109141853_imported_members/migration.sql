CREATE TYPE "workspace_member_status" AS ENUM('active', 'imported');--> statement-breakpoint
ALTER TABLE "workspace_members" ADD COLUMN "status" "workspace_member_status";--> statement-breakpoint
UPDATE "workspace_members" SET "status" = 'active';--> statement-breakpoint
ALTER TABLE "workspace_members" ALTER COLUMN "status" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "workspace_members" ADD COLUMN "email" text;--> statement-breakpoint
ALTER TABLE "workspace_members" ALTER COLUMN "user_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "workspace_members" ALTER COLUMN "role" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "workspace_members" ALTER COLUMN "role" DROP NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "workspace_members_workspace_id_email_key" ON "workspace_members" ("workspace_id","email");--> statement-breakpoint
ALTER TABLE "workspace_members" ADD CONSTRAINT "workspace_members_status_identity_check" CHECK (("status" = 'active' and "user_id" is not null and "role" is not null and "email" is null) or ("status" = 'imported' and "user_id" is null and "role" is null and "email" is not null));