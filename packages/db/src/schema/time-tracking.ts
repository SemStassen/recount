import { isNull, sql } from "drizzle-orm";
import {
  check,
  foreignKey,
  pgTable,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

import { metadataColumns, primaryIdColumn } from "../snippets";
import { projectsTable } from "./project";
import { workspacesTable } from "./workspace";

export const trackedTimeTable = pgTable(
  "tracked_time",
  {
    ...primaryIdColumn(),
    // References
    workspaceId: uuid("workspace_id")
      .references(() => workspacesTable.id, { onDelete: "cascade" })
      .notNull(),
    workspaceMemberId: uuid("workspace_member_id").notNull(),
    projectId: uuid("project_id"),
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
      name: "tracked_time_project_workspace_fk",
      columns: [table.projectId, table.workspaceId],
      foreignColumns: [projectsTable.id, projectsTable.workspaceId],
    }).onDelete("no action"),
    uniqueIndex("tracked_time_one_running_timer_per_member")
      .on(table.workspaceMemberId)
      .where(isNull(table.stoppedAt)),
    check(
      "tracked_time_valid_range",
      sql`${table.stoppedAt} is null or ${table.stoppedAt} >= ${table.startedAt}`
    ),
  ]
);
