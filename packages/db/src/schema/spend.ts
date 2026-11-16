import { sql } from "drizzle-orm";
import {
  check,
  foreignKey,
  index,
  numeric,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

import { metadataColumns, primaryIdColumn } from "../snippets.ts";
import { projectsTable } from "./project.ts";
import { workspaceMembersTable } from "./workspace-member.ts";
import { workspacesTable } from "./workspace.ts";

export const spendsTable = pgTable(
  "spends",
  {
    ...primaryIdColumn(),
    workspaceId: uuid("workspace_id")
      .references(() => workspacesTable.id, {
        name: "spends_workspace_id_fkey",
        onDelete: "cascade",
      })
      .notNull(),
    projectId: uuid("project_id"),
    workspaceMemberId: uuid("workspace_member_id"),
    periodStart: timestamp("period_start", {
      withTimezone: true,
      precision: 0,
    }).notNull(),
    periodEnd: timestamp("period_end", {
      withTimezone: true,
      precision: 0,
    }).notNull(),
    amount: numeric("amount", { precision: 12, scale: 2 }).notNull(),
    vendor: text("vendor").notNull(),
    note: text("note").default("").notNull(),
    ...metadataColumns(),
  },
  (table) => [
    foreignKey({
      name: "spends_project_id_workspace_id_fkey",
      columns: [table.projectId, table.workspaceId],
      foreignColumns: [projectsTable.id, projectsTable.workspaceId],
    }).onDelete("restrict"),
    foreignKey({
      name: "spends_workspace_member_id_workspace_id_fkey",
      columns: [table.workspaceMemberId, table.workspaceId],
      foreignColumns: [
        workspaceMembersTable.id,
        workspaceMembersTable.workspaceId,
      ],
    }).onDelete("restrict"),
    index("spends_workspace_id_period_start_idx").on(
      table.workspaceId,
      table.periodStart
    ),
    check(
      "spends_one_target_check",
      sql`num_nonnulls(${table.projectId}, ${table.workspaceMemberId}) = 1`
    ),
    check(
      "spends_valid_period_check",
      sql`${table.periodEnd} > ${table.periodStart}`
    ),
    check("spends_non_negative_amount_check", sql`${table.amount} >= 0`),
  ]
);
