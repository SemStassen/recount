import {
  boolean,
  foreignKey,
  pgTable,
  text,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

import { metadataColumns, primaryIdColumn } from "../snippets.ts";
import { clientsTable } from "./client.ts";
import { workspacesTable } from "./workspace.ts";

export const projectsTable = pgTable(
  "projects",
  {
    ...primaryIdColumn(),
    // References
    workspaceId: uuid("workspace_id")
      .references(() => workspacesTable.id, {
        name: "projects_workspace_id_fkey",
        onDelete: "cascade",
      })
      .notNull(),
    clientId: uuid("client_id"),
    // Columns
    name: text("name").notNull(),
    isBillable: boolean("is_billable").default(true).notNull(),
    color: text("color").default("#ffffff").notNull(),
    summary: text("summary").default("").notNull(),
    ...metadataColumns(),
  },
  (table) => [
    foreignKey({
      name: "projects_client_id_workspace_id_fkey",
      columns: [table.clientId, table.workspaceId],
      foreignColumns: [clientsTable.id, clientsTable.workspaceId],
    }).onDelete("restrict"),
    // Lets workspace-scoped children verify a project belongs to their workspace.
    uniqueIndex("projects_id_workspace_id_key").on(table.id, table.workspaceId),
  ]
);
