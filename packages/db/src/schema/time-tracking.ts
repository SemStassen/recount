import { isNull, sql } from "drizzle-orm";
import {
  check,
  foreignKey,
  pgTable,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

import { metadataColumns, primaryIdColumn } from "../snippets.ts";
import { projectsTable } from "./project.ts";
import { workspaceMembersTable } from "./workspace-member.ts";
import { workspacesTable } from "./workspace.ts";

export const timeEntriesTable = pgTable(
  "time_entries",
  {
    ...primaryIdColumn(),
    // References
    workspaceId: uuid("workspace_id")
      .references(() => workspacesTable.id, { onDelete: "cascade" })
      .notNull(),
    workspaceMemberId: uuid("workspace_member_id")
      .references(() => workspaceMembersTable.id, { onDelete: "cascade" })
      .notNull(),
    projectId: uuid("project_id").references(() => projectsTable.id, {
      onDelete: "set null",
    }),
    // Columns
    startedAt: timestamp("started_at", {
      withTimezone: true,
      precision: 0,
    }).notNull(),
    stoppedAt: timestamp("stopped_at", {
      withTimezone: true,
      precision: 0,
    }),
    ...metadataColumns(),
  },
  (table) => [
    foreignKey({
      name: "time_entry_project_workspace_fk",
      columns: [table.projectId, table.workspaceId],
      foreignColumns: [projectsTable.id, projectsTable.workspaceId],
    }).onDelete("no action"),
    uniqueIndex("time_entry_one_running_timer_per_member")
      .on(table.workspaceMemberId)
      .where(isNull(table.stoppedAt)),
    check(
      "time_entry_valid_range",
      sql`${table.stoppedAt} is null or ${table.stoppedAt} >= ${table.startedAt}`
    ),
  ]
);
