import { WorkspaceRole } from "@recount/kernel";
import { sql } from "drizzle-orm";
import {
  foreignKey,
  pgEnum,
  pgPolicy,
  pgTable,
  text,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

import { currentScopeId } from "../database-scope.ts";
import {
  primaryIdColumn,
  metadataColumns,
  workspacePolicy,
} from "../snippets.ts";
import { usersTable } from "./identity.ts";
import { filesTable, workspacesTable } from "./workspace.ts";

export const workspaceMemberRoleEnum = pgEnum(
  "workspace_member_role",
  WorkspaceRole.literals
);

export const workspaceMembersTable = pgTable(
  "workspace_members",
  {
    ...primaryIdColumn(),
    userId: uuid("user_id")
      .references(() => usersTable.id, {
        name: "workspace_members_user_id_fkey",
        onDelete: "cascade",
      })
      .notNull(),
    workspaceId: uuid("workspace_id")
      .references(() => workspacesTable.id, {
        name: "workspace_members_workspace_id_fkey",
        onDelete: "cascade",
      })
      .notNull(),
    role: workspaceMemberRoleEnum("role").default("member").notNull(),
    username: text("username").notNull(),
    avatarFileId: uuid("avatar_file_id"),
    ...metadataColumns(),
  },
  (table) => [
    workspacePolicy("workspace_members", table.workspaceId),
    pgPolicy("workspace_members_user_policy", {
      for: "select",
      using: sql`${table.userId} = ${currentScopeId("User")}`,
    }),
    foreignKey({
      name: "workspace_members_avatar_file_id_workspace_id_fkey",
      columns: [table.avatarFileId, table.workspaceId],
      foreignColumns: [filesTable.id, filesTable.workspaceId],
    }),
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
