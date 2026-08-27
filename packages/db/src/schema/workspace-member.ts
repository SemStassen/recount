import { WorkspaceRole } from "@recount/kernel";
import { pgEnum, pgTable, text, uniqueIndex, uuid } from "drizzle-orm/pg-core";

import { primaryIdColumn, metadataColumns } from "../snippets.ts";
import { usersTable } from "./identity.ts";
import { workspacesTable } from "./workspace.ts";

export const workspaceMemberRoleEnum = pgEnum(
  "workspace_member_role",
  WorkspaceRole.literals
);

export const workspaceMembersTable = pgTable(
  "workspace_members",
  {
    ...primaryIdColumn(),
    // References
    userId: uuid("user_id")
      .references(() => usersTable.id, { onDelete: "cascade" })
      .notNull(),
    workspaceId: uuid("workspace_id")
      .references(() => workspacesTable.id, { onDelete: "cascade" })
      .notNull(),
    // Columns
    role: workspaceMemberRoleEnum("role").default("member").notNull(),
    username: text("username").notNull(),
    ...metadataColumns(),
  },
  (table) => [
    uniqueIndex("workspace_members_workspace_id_user_id_unique").on(
      table.workspaceId,
      table.userId
    ),
  ]
);
