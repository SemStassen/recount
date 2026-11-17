import { sql } from "drizzle-orm";
import { check, foreignKey, numeric, pgTable, uuid } from "drizzle-orm/pg-core";

import { metadataColumns } from "../snippets.ts";
import { projectsTable } from "./project.ts";
import { workspacesTable } from "./workspace.ts";

export const projectBudgetsTable = pgTable(
  "project_budgets",
  {
    projectId: uuid("project_id").primaryKey(),
    workspaceId: uuid("workspace_id")
      .references(() => workspacesTable.id, {
        name: "project_budgets_workspace_id_fkey",
        onDelete: "cascade",
      })
      .notNull(),
    amount: numeric("amount", { precision: 15, scale: 2 }).notNull(),
    ...metadataColumns(),
  },
  (table) => [
    foreignKey({
      name: "project_budgets_project_id_workspace_id_fkey",
      columns: [table.projectId, table.workspaceId],
      foreignColumns: [projectsTable.id, projectsTable.workspaceId],
    }).onDelete("cascade"),
    check("project_budgets_positive_amount_check", sql`${table.amount} > 0`),
  ]
);
