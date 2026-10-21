import { isNull, sql } from "drizzle-orm";
import {
  check,
  foreignKey,
  index,
  pgEnum,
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
    // Prevents time entries from ending before they start.
    check(
      "time_entries_valid_range_check",
      sql`${table.stoppedAt} is null or ${table.stoppedAt} >= ${table.startedAt}`
    ),
  ]
);

export const timeEntryHistoryKindEnum = pgEnum("time_entry_history_kind", [
  "created",
  "updated",
  "deleted",
]);

const historyTimestamp = (name: string) =>
  timestamp(name, { withTimezone: true, precision: 0 });

/**
 * One row per write to a Time Entry, kept after the entry is deleted. Each
 * `from_`/`to_` pair is set only when that field changed. The ids are
 * snapshots, not references, so deleting a Project keeps its history.
 */
export const timeEntryHistoryTable = pgTable(
  "time_entry_history",
  {
    ...primaryIdColumn(),
    // References
    workspaceId: uuid("workspace_id")
      .references(() => workspacesTable.id, {
        name: "time_entry_history_workspace_id_fkey",
        onDelete: "cascade",
      })
      .notNull(),
    timeEntryId: uuid("time_entry_id").notNull(),
    /** Who made the change; null for imported history. */
    workspaceMemberId: uuid("workspace_member_id"),
    // Columns
    kind: timeEntryHistoryKindEnum("kind").notNull(),
    fromProjectId: uuid("from_project_id"),
    toProjectId: uuid("to_project_id"),
    fromActivityId: uuid("from_activity_id"),
    toActivityId: uuid("to_activity_id"),
    fromStartedAt: historyTimestamp("from_started_at"),
    toStartedAt: historyTimestamp("to_started_at"),
    fromStoppedAt: historyTimestamp("from_stopped_at"),
    toStoppedAt: historyTimestamp("to_stopped_at"),
    createdAt: timestamp("created_at", { withTimezone: true, precision: 3 })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    // Cross-tenant workspace member reference. Removing a member must not erase their part of the history.
    foreignKey({
      name: "time_entry_history_workspace_member_id_workspace_id_fkey",
      columns: [table.workspaceMemberId, table.workspaceId],
      foreignColumns: [
        workspaceMembersTable.id,
        workspaceMembersTable.workspaceId,
      ],
    }).onDelete("no action"),
    index("time_entry_history_time_entry_id_created_at_idx").on(
      table.timeEntryId,
      table.createdAt
    ),
  ]
);
