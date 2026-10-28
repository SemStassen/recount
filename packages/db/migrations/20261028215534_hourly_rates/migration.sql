ALTER TABLE "clients" ADD COLUMN "hourly_rate" numeric(12,2);--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "hourly_rate" numeric(12,2);--> statement-breakpoint
ALTER TABLE "workspaces" ADD COLUMN "currency" text DEFAULT 'EUR' NOT NULL;--> statement-breakpoint
ALTER TABLE "workspaces" ADD COLUMN "hourly_rate" numeric(12,2);