import { isNull, sql } from "drizzle-orm";
import {
  check,
  foreignKey,
  index,
  pgTable,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

import { metadataColumns, primaryIdColumn } from "../snippets.ts";
import { activitiesTable } from "./activity.ts";
import { projectsTable } from "./project.ts";
import { workspaceMembersTable } from "./workspace-member.ts";
import { workspacesTable } from "./workspace.ts";

export const timeEntriesTable = pgTable(
  "time_entries",
  {
    ...primaryIdColumn(),
    // References
    workspaceId: uuid("workspace_id")
      .references(() => workspacesTable.id, {
        name: "time_entries_workspace_id_fkey",
        onDelete: "cascade",
      })
      .notNull(),
    workspaceMemberId: uuid("workspace_member_id").notNull(),
    projectId: uuid("project_id"),
    activityId: uuid("activity_id"),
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
    // Cross-tenant project reference.
    foreignKey({
      name: "time_entries_project_id_workspace_id_fkey",
      columns: [table.projectId, table.workspaceId],
      foreignColumns: [projectsTable.id, projectsTable.workspaceId],
    }).onDelete("no action"),
    foreignKey({
      name: "time_entries_activity_id_workspace_id_fkey",
      columns: [table.activityId, table.workspaceId],
      foreignColumns: [activitiesTable.id, activitiesTable.workspaceId],
    }).onDelete("no action"),
    // Cross-tenant workspace member reference.
    foreignKey({
      name: "time_entries_workspace_member_id_workspace_id_fkey",
      columns: [table.workspaceMemberId, table.workspaceId],
      foreignColumns: [
        workspaceMembersTable.id,
        workspaceMembersTable.workspaceId,
      ],
    }).onDelete("cascade"),
    // Allows at most one running entry per member.
    uniqueIndex("time_entries_one_running_per_member_idx")
      .on(table.workspaceMemberId)
      .where(isNull(table.stoppedAt)),
    index("time_entries_workspace_member_id_started_at_idx").on(
      table.workspaceMemberId,
      table.startedAt
    ),
    // Prevents time entries from ending before they start.
    check(
      "time_entries_valid_range_check",
      sql`${table.stoppedAt} is null or ${table.stoppedAt} >= ${table.startedAt}`
    ),
  ]
);
