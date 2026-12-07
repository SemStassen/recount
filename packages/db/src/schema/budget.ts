import { sql } from "drizzle-orm";
import {
  check,
  date,
  foreignKey,
  numeric,
  pgTable,
  uuid,
} from "drizzle-orm/pg-core";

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
    amount: numeric("amount").notNull(),
    renewalFirstDay: date("renewal_first_day", { mode: "string" }),
    ...metadataColumns(),
  },
  (table) => [
    foreignKey({
      name: "project_budgets_project_id_workspace_id_fkey",
      columns: [table.projectId, table.workspaceId],
      foreignColumns: [projectsTable.id, projectsTable.workspaceId],
    }).onDelete("cascade"),
    check("project_budgets_positive_amount_check", sql`${table.amount} > 0`),
    check(
      "project_budgets_renewal_first_day_of_month_check",
      sql`extract(day from ${table.renewalFirstDay}) = 1`
    ),
  ]
);
