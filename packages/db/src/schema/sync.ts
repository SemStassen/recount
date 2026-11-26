import {
  bigint,
  foreignKey,
  index,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

import { workspaceMembersTable } from "./workspace-member.ts";
import { workspacesTable } from "./workspace.ts";

export const commandLogTable = pgTable(
  "command_log",
  {
    seq: bigint("seq", { mode: "number" })
      .primaryKey()
      .generatedAlwaysAsIdentity(),
    workspaceId: uuid("workspace_id")
      .references(() => workspacesTable.id, {
        name: "command_log_workspace_id_fkey",
        onDelete: "cascade",
      })
      .notNull(),
    commandId: uuid("command_id").notNull(),
    workspaceMemberId: uuid("workspace_member_id").notNull(),
    tag: text("tag").notNull(),
    command: jsonb("command").notNull(),
    appliedAt: timestamp("applied_at", { withTimezone: true, precision: 3 })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex("command_log_workspace_id_command_id_key").on(
      table.workspaceId,
      table.commandId
    ),
    // Indexes PostgreSQL checks on command_log_workspace_member_id_workspace_id_fkey.
    index("command_log_workspace_member_id_workspace_id_idx").on(
      table.workspaceMemberId,
      table.workspaceId
    ),
    foreignKey({
      name: "command_log_workspace_member_id_workspace_id_fkey",
      columns: [table.workspaceMemberId, table.workspaceId],
      foreignColumns: [
        workspaceMembersTable.id,
        workspaceMembersTable.workspaceId,
      ],
    }).onDelete("restrict"),
  ]
);
