import { sql } from "drizzle-orm";
import {
  check,
  foreignKey,
  numeric,
  pgTable,
  text,
  unique,
  uuid,
} from "drizzle-orm/pg-core";

import { metadataColumns, primaryIdColumn } from "../snippets.ts";
import { projectsTable } from "./project.ts";
import { workspaceMembersTable } from "./workspace-member.ts";
import { workspacesTable } from "./workspace.ts";

export const billingSettingsTable = pgTable("billing_settings", {
  workspaceId: uuid("workspace_id")
    .primaryKey()
    .references(() => workspacesTable.id, {
      name: "billing_settings_workspace_id_fkey",
      onDelete: "cascade",
    }),
  currency: text("currency").notNull(),
  ...metadataColumns(),
});

export const hourlyRatesTable = pgTable(
  "hourly_rates",
  {
    ...primaryIdColumn(),
    workspaceId: uuid("workspace_id")
      .references(() => workspacesTable.id, {
        name: "hourly_rates_workspace_id_fkey",
        onDelete: "cascade",
      })
      .notNull(),
    // Neither set means the rate of the Workspace.
    projectId: uuid("project_id"),
    workspaceMemberId: uuid("workspace_member_id"),
    amount: numeric("amount", { precision: 12, scale: 2 }).notNull(),
    ...metadataColumns(),
  },
  (table) => [
    foreignKey({
      name: "hourly_rates_project_id_workspace_id_fkey",
      columns: [table.projectId, table.workspaceId],
      foreignColumns: [projectsTable.id, projectsTable.workspaceId],
    }).onDelete("cascade"),
    foreignKey({
      name: "hourly_rates_workspace_member_id_workspace_id_fkey",
      columns: [table.workspaceMemberId, table.workspaceId],
      foreignColumns: [
        workspaceMembersTable.id,
        workspaceMembersTable.workspaceId,
      ],
    }).onDelete("cascade"),
    unique("hourly_rates_target_key")
      .on(table.workspaceId, table.projectId, table.workspaceMemberId)
      .nullsNotDistinct(),
    check(
      "hourly_rates_one_target_check",
      sql`num_nonnulls(${table.projectId}, ${table.workspaceMemberId}) <= 1`
    ),
  ]
);
