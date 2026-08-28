ALTER TABLE "time_record" RENAME TO "time_entries";--> statement-breakpoint
ALTER TABLE "time_entries" DROP CONSTRAINT "time_record_workspace_member_id_workspace_members_id_fkey";--> statement-breakpoint
ALTER TABLE "time_entries" RENAME CONSTRAINT "time_record_valid_range" TO "time_entries_valid_range_check";--> statement-breakpoint
ALTER INDEX "projects_id_workspace_id_unique" RENAME TO "projects_id_workspace_id_key";--> statement-breakpoint
ALTER INDEX "time_record_one_running_timer_per_member" RENAME TO "time_entries_one_running_per_member_idx";--> statement-breakpoint
ALTER INDEX "workspace_members_workspace_id_user_id_unique" RENAME TO "workspace_members_workspace_id_user_id_key";--> statement-breakpoint
ALTER TABLE "projects" RENAME CONSTRAINT "projects_workspace_id_workspaces_id_fkey" TO "projects_workspace_id_fkey";--> statement-breakpoint
ALTER TABLE "time_entries" RENAME CONSTRAINT "time_record_workspace_id_workspaces_id_fkey" TO "time_entries_workspace_id_fkey";--> statement-breakpoint
ALTER TABLE "time_entries" RENAME CONSTRAINT "time_record_project_workspace_fk" TO "time_entries_project_id_workspace_id_fkey";--> statement-breakpoint
ALTER TABLE "workspace_members" RENAME CONSTRAINT "workspace_members_user_id_users_id_fkey" TO "workspace_members_user_id_fkey";--> statement-breakpoint
ALTER TABLE "workspace_members" RENAME CONSTRAINT "workspace_members_workspace_id_workspaces_id_fkey" TO "workspace_members_workspace_id_fkey";--> statement-breakpoint
CREATE UNIQUE INDEX "workspace_members_id_workspace_id_key" ON "workspace_members" ("id","workspace_id");--> statement-breakpoint
ALTER TABLE "time_entries" ADD CONSTRAINT "time_entries_workspace_member_id_workspace_id_fkey" FOREIGN KEY ("workspace_member_id","workspace_id") REFERENCES "workspace_members"("id","workspace_id") ON DELETE CASCADE;