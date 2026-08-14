import {
  boolean,
  jsonb,
  pgTable,
  text,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

import { metadataColumns, primaryIdColumn } from "../snippets.ts";
import { workspacesTable } from "./workspace.ts";

export const projectsTable = pgTable(
  "projects",
  {
    ...primaryIdColumn(),
    // References
    workspaceId: uuid("workspace_id")
      .references(() => workspacesTable.id, { onDelete: "cascade" })
      .notNull(),
    // Columns
    name: text("name").notNull(),
    isBillable: boolean("is_billable").default(false).notNull(),
    notes: jsonb("notes"),
    ...metadataColumns(),
  },
  (table) => [
    uniqueIndex("projects_id_workspace_id_unique").on(
      table.id,
      table.workspaceId
    ),
  ]
);
