import { WorkspaceRole } from "@recount/kernel";
import { sql } from "drizzle-orm";
import {
  check,
  foreignKey,
  pgEnum,
  pgTable,
  text,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

import { primaryIdColumn, metadataColumns } from "../snippets.ts";
import { usersTable } from "./identity.ts";
import { filesTable, workspacesTable } from "./workspace.ts";

export const workspaceMemberRoleEnum = pgEnum(
  "workspace_member_role",
  WorkspaceRole.literals
);

export const workspaceMemberStatusEnum = pgEnum("workspace_member_status", [
  "active",
  "imported",
]);

export const workspaceMembersTable = pgTable(
  "workspace_members",
  {
    ...primaryIdColumn(),
    status: workspaceMemberStatusEnum("status").notNull(),
    userId: uuid("user_id").references(() => usersTable.id, {
      name: "workspace_members_user_id_fkey",
      onDelete: "cascade",
    }),
    workspaceId: uuid("workspace_id")
      .references(() => workspacesTable.id, {
        name: "workspace_members_workspace_id_fkey",
        onDelete: "cascade",
      })
      .notNull(),
    role: workspaceMemberRoleEnum("role"),
    username: text("username").notNull(),
    avatarFileId: uuid("avatar_file_id"),
    // An Imported Member keeps the email that a User claims it with.
    email: text("email"),
    ...metadataColumns(),
  },
  (table) => [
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
    uniqueIndex("workspace_members_workspace_id_email_key").on(
      table.workspaceId,
      table.email
    ),
    check(
      "workspace_members_status_identity_check",
      sql`(${table.status} = 'active' and ${table.userId} is not null and ${table.role} is not null and ${table.email} is null) or (${table.status} = 'imported' and ${table.userId} is null and ${table.role} is null and ${table.email} is not null)`
    ),
  ]
);
