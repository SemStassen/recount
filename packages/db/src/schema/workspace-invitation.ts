import { sql } from "drizzle-orm";
import {
  foreignKey,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

import { metadataColumns, primaryIdColumn } from "../snippets.ts";
import { workspaceMembersTable } from "./workspace-member.ts";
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
    // The Inactive Workspace Member that accepting the invitation claims, chosen when it was sent.
    inactiveWorkspaceMemberId: uuid("inactive_workspace_member_id"),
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
    foreignKey({
      name: "workspace_invitations_inactive_workspace_member_id_workspace_id_fkey",
      columns: [table.inactiveWorkspaceMemberId, table.workspaceId],
      foreignColumns: [
        workspaceMembersTable.id,
        workspaceMembersTable.workspaceId,
      ],
    }),
    uniqueIndex("workspace_invitations_one_pending_per_email_idx")
      .on(table.workspaceId, table.email)
      .where(sql`${table.status} = 'pending'`),
  ]
);
