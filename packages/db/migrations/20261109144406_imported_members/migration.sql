CREATE TYPE "workspace_member_status" AS ENUM('active', 'imported');--> statement-breakpoint
CREATE TABLE "workspace_member_links" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"workspace_id" uuid NOT NULL,
	"workspace_member_id" uuid NOT NULL,
	"provider" text NOT NULL,
	"external_scope_id" text NOT NULL,
	"external_person_id" text NOT NULL,
	"email" text,
	"created_at" timestamp(0) with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp(0) with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "workspace_member_links_email_lowercase_check" CHECK ("email" = lower("email"))
);
--> statement-breakpoint
ALTER TABLE "workspace_invitations" ADD COLUMN "imported_workspace_member_id" uuid;--> statement-breakpoint
ALTER TABLE "workspace_members" ADD COLUMN "status" "workspace_member_status";--> statement-breakpoint
UPDATE "workspace_members" SET "status" = 'active';--> statement-breakpoint
ALTER TABLE "workspace_members" ALTER COLUMN "status" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "workspace_members" ALTER COLUMN "user_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "workspace_members" ALTER COLUMN "role" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "workspace_members" ALTER COLUMN "role" DROP NOT NULL;--> statement-breakpoint
CREATE INDEX "workspace_member_links_workspace_member_id_workspace_id_idx" ON "workspace_member_links" ("workspace_member_id","workspace_id");--> statement-breakpoint
CREATE INDEX "workspace_member_links_workspace_id_email_idx" ON "workspace_member_links" ("workspace_id","email");--> statement-breakpoint
CREATE UNIQUE INDEX "workspace_member_links_workspace_source_key" ON "workspace_member_links" ("workspace_id","provider","external_scope_id","external_person_id");--> statement-breakpoint
ALTER TABLE "workspace_invitations" ADD CONSTRAINT "workspace_invitations_imported_workspace_member_id_workspace_id_fkey" FOREIGN KEY ("imported_workspace_member_id","workspace_id") REFERENCES "workspace_members"("id","workspace_id");--> statement-breakpoint
ALTER TABLE "workspace_member_links" ADD CONSTRAINT "workspace_member_links_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "workspace_member_links" ADD CONSTRAINT "workspace_member_links_workspace_member_id_workspace_id_fkey" FOREIGN KEY ("workspace_member_id","workspace_id") REFERENCES "workspace_members"("id","workspace_id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "workspace_members" ADD CONSTRAINT "workspace_members_status_identity_check" CHECK (("status" = 'active' and "user_id" is not null and "role" is not null) or ("status" = 'imported' and "user_id" is null and "role" is null));