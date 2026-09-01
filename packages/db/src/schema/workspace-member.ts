import { WorkspaceRole } from "@recount/kernel";
import {
  foreignKey,
  pgEnum,
  pgTable,
  text,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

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
    foreignKey({
      name: "workspace_members_user_id_fkey",
      columns: [table.userId],
      foreignColumns: [usersTable.id],
    }).onDelete("cascade"),
    foreignKey({
      name: "workspace_members_workspace_id_fkey",
      columns: [table.workspaceId],
      foreignColumns: [workspacesTable.id],
    }).onDelete("cascade"),
    uniqueIndex("workspace_members_id_workspace_id_key").on(
      table.id,
      table.workspaceId
    ),
    uniqueIndex("workspace_members_workspace_id_user_id_key").on(
      table.workspaceId,
      table.userId
    ),
  ]
);
