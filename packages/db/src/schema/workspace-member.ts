import { WorkspaceRole } from "@recount/kernel";
import { pgEnum, pgTable, uniqueIndex, uuid } from "drizzle-orm/pg-core";

import { primaryIdColumn, metadataColumns } from "../snippets";
import { usersTable } from "./identity";
import { workspacesTable } from "./workspace";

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
    ...metadataColumns(),
  },
  (table) => [
    uniqueIndex("workspace_members_workspace_id_user_id_unique").on(
      table.workspaceId,
      table.userId
    ),
  ]
);
