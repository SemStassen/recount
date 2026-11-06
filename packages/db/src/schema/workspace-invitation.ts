import { WorkspaceInvitationStatus } from "@recount/kernel";
import { sql } from "drizzle-orm";
import {
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

import { metadataColumns, primaryIdColumn } from "../snippets.ts";
import { workspacesTable } from "./workspace.ts";

export const workspaceInvitationStatusEnum = pgEnum(
  "workspace_invitation_status",
  WorkspaceInvitationStatus.literals
);

export const workspaceInvitationsTable = pgTable(
  "workspace_invitations",
  {
    ...primaryIdColumn(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspacesTable.id, {
        name: "workspace_invitations_workspace_id_fkey",
        onDelete: "cascade",
      }),
    email: text("email").notNull(),
    status: workspaceInvitationStatusEnum("status")
      .default("pending")
      .notNull(),
    expiresAt: timestamp("expires_at", {
      withTimezone: true,
      precision: 0,
    }).notNull(),
    ...metadataColumns(),
  },
  (table) => [
    uniqueIndex("workspace_invitations_one_pending_per_email_idx")
      .on(table.workspaceId, table.email)
      .where(sql`${table.status} = 'pending'`),
  ]
);
