import { pgTable, boolean, uuid, text, jsonb } from "drizzle-orm/pg-core";

import {
  primaryIdColumn,
  metadataColumns,
  archivedAtColumn,
} from "../snippets";
import { workspacesTable } from "./workspace";

export const projectsTable = pgTable("projects", {
  ...primaryIdColumn(),
  // References
  workspaceId: uuid("workspace_id")
    .references(() => workspacesTable.id, { onDelete: "cascade" })
    .notNull(),
  // Columns
  name: text("name").notNull(),
  isBillable: boolean("is_billable").default(false).notNull(),
  notes: jsonb("notes"),
  ...archivedAtColumn(),
  ...metadataColumns(),
});
