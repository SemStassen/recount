import { isNull, sql } from "drizzle-orm";
import {
  check,
  foreignKey,
  index,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

import {
  metadataColumns,
  primaryIdColumn,
  workspacePolicy,
} from "../snippets.ts";
import { activitiesTable } from "./activity.ts";
import { projectsTable } from "./project.ts";
import { workspaceMembersTable } from "./workspace-member.ts";
import { workspacesTable } from "./workspace.ts";

export const timeEntriesTable = pgTable(
  "time_entries",
  {
    ...primaryIdColumn(),
    workspaceId: uuid("workspace_id")
      .references(() => workspacesTable.id, {
        name: "time_entries_workspace_id_fkey",
        onDelete: "cascade",
      })
      .notNull(),
    workspaceMemberId: uuid("workspace_member_id").notNull(),
    projectId: uuid("project_id"),
    activityId: uuid("activity_id"),
    startedAt: timestamp("started_at", {
      withTimezone: true,
      precision: 0,
    }).notNull(),
    stoppedAt: timestamp("stopped_at", {
      withTimezone: true,
      precision: 0,
    }),
    notes: text("notes").default("").notNull(),
    ...metadataColumns(),
  },
  (table) => [
    workspacePolicy("time_entries", table.workspaceId),
    foreignKey({
      name: "time_entries_project_id_workspace_id_fkey",
      columns: [table.projectId, table.workspaceId],
      foreignColumns: [projectsTable.id, projectsTable.workspaceId],
    }).onDelete("restrict"),
    foreignKey({
      name: "time_entries_activity_id_workspace_id_fkey",
      columns: [table.activityId, table.workspaceId],
      foreignColumns: [activitiesTable.id, activitiesTable.workspaceId],
    }).onDelete("restrict"),
    foreignKey({
      name: "time_entries_workspace_member_id_workspace_id_fkey",
      columns: [table.workspaceMemberId, table.workspaceId],
      foreignColumns: [
        workspaceMembersTable.id,
        workspaceMembersTable.workspaceId,
      ],
    }).onDelete("restrict"),
    uniqueIndex("time_entries_one_running_per_member_idx")
      .on(table.workspaceMemberId)
      .where(isNull(table.stoppedAt)),
    index("time_entries_workspace_member_id_started_at_idx").on(
      table.workspaceMemberId,
      table.startedAt
    ),
    check(
      "time_entries_valid_range_check",
      sql`${table.stoppedAt} is null or ${table.stoppedAt} >= ${table.startedAt}`
    ),
  ]
);
