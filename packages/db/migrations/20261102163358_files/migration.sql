CREATE TABLE "files" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"workspace_id" uuid NOT NULL,
	"content_type" text NOT NULL,
	"created_at" timestamp(0) with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp(0) with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "workspace_members" ADD COLUMN "avatar_file_id" uuid;--> statement-breakpoint
ALTER TABLE "workspaces" ADD COLUMN "logo_file_id" uuid;--> statement-breakpoint
CREATE UNIQUE INDEX "files_id_workspace_id_key" ON "files" ("id","workspace_id");--> statement-breakpoint
ALTER TABLE "files" ADD CONSTRAINT "files_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "workspace_members" ADD CONSTRAINT "workspace_members_avatar_file_id_workspace_id_fkey" FOREIGN KEY ("avatar_file_id","workspace_id") REFERENCES "files"("id","workspace_id");--> statement-breakpoint
ALTER TABLE "workspaces" ADD CONSTRAINT "workspaces_logo_file_id_id_fkey" FOREIGN KEY ("logo_file_id","id") REFERENCES "files"("id","workspace_id");