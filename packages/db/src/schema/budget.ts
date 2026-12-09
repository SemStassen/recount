import { sql } from "drizzle-orm";
import {
  check,
  date,
  foreignKey,
  numeric,
  pgEnum,
  pgTable,
  uuid,
} from "drizzle-orm/pg-core";

import { metadataColumns } from "../snippets.ts";
import { projectsTable } from "./project.ts";
import { workspacesTable } from "./workspace.ts";

export const projectBudgetRenewalEnum = pgEnum("project_budget_renewal", [
  "never",
  "monthly",
]);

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
    renewal: projectBudgetRenewalEnum("renewal").notNull(),
    retainerFirstDay: date("retainer_first_day", { mode: "string" }),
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
      "project_budgets_retainer_first_day_when_renewing_check",
      sql`(${table.renewal} = 'never') = (${table.retainerFirstDay} is null)`
    ),
    check(
      "project_budgets_retainer_first_day_of_month_check",
      sql`extract(day from ${table.retainerFirstDay}) = 1`
    ),
  ]
);
