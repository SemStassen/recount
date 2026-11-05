import {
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
import { workspacesTable } from "./workspace.ts";

export const activitiesTable = pgTable(
  "activities",
  {
    ...primaryIdColumn(),
    workspaceId: uuid("workspace_id")
      .references(() => workspacesTable.id, {
        name: "activities_workspace_id_fkey",
        onDelete: "cascade",
      })
      .notNull(),
    name: text("name").notNull(),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    ...metadataColumns(),
  },
  (table) => [
    workspacePolicy("activities", table.workspaceId),
    uniqueIndex("activities_id_workspace_id_key").on(
      table.id,
      table.workspaceId
    ),
  ]
);
