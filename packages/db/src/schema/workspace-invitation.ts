import { sql } from "drizzle-orm";
import {
  pgEnum,
  pgPolicy,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

import { currentScopeId } from "../database-scope.ts";
import {
  metadataColumns,
  primaryIdColumn,
  workspacePolicy,
} from "../snippets.ts";
import { workspacesTable } from "./workspace.ts";

export const workspaceInvitationStatusEnum = pgEnum(
  "workspace_invitation_status",
  ["pending", "accepted", "revoked"]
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
    workspacePolicy("workspace_invitations", table.workspaceId),
    pgPolicy("workspace_invitations_workspace_invitation_policy", {
      for: "select",
      using: sql`${table.id} = ${currentScopeId("WorkspaceInvitation")}`,
    }),
    uniqueIndex("workspace_invitations_one_pending_per_email_idx")
      .on(table.workspaceId, table.email)
      .where(sql`${table.status} = 'pending'`),
  ]
);
