ALTER TABLE "workspace_invitations" RENAME COLUMN "imported_workspace_member_id" TO "inactive_workspace_member_id";--> statement-breakpoint
ALTER TABLE "workspace_invitations" RENAME CONSTRAINT "workspace_invitations_imported_workspace_member_id_workspace_id_fkey" TO "workspace_invitations_inactive_workspace_member_id_workspace_id_fkey";--> statement-breakpoint
ALTER TABLE "workspace_members" ADD COLUMN "former_user_id" uuid;--> statement-breakpoint
ALTER TABLE "workspace_members" DROP CONSTRAINT "workspace_members_status_identity_check";--> statement-breakpoint
ALTER TABLE "workspace_members" ALTER COLUMN "status" SET DATA TYPE text;--> statement-breakpoint
UPDATE "workspace_members" SET "status" = 'inactive' WHERE "status" = 'imported';--> statement-breakpoint
DROP TYPE "workspace_member_status";--> statement-breakpoint
CREATE TYPE "workspace_member_status" AS ENUM('active', 'inactive');--> statement-breakpoint
ALTER TABLE "workspace_members" ALTER COLUMN "status" SET DATA TYPE "workspace_member_status" USING "status"::"workspace_member_status";--> statement-breakpoint
ALTER TABLE "workspace_members" ADD CONSTRAINT "workspace_members_former_user_id_fkey" FOREIGN KEY ("former_user_id") REFERENCES "users"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "workspace_members" DROP CONSTRAINT "workspace_members_user_id_fkey", ADD CONSTRAINT "workspace_members_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "workspace_members" ADD CONSTRAINT "workspace_members_status_identity_check" CHECK (("status" = 'active' and "user_id" is not null and "role" is not null and "former_user_id" is null) or ("status" = 'inactive' and "user_id" is null and "role" is null));
