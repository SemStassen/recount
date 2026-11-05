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

import {
  metadataColumns,
  primaryIdColumn,
  workspacePolicy,
} from "../snippets.ts";
import { clientsTable } from "./client.ts";
import { projectsTable } from "./project.ts";
import { workspacesTable } from "./workspace.ts";

export const billingSettingsTable = pgTable(
  "billing_settings",
  {
    workspaceId: uuid("workspace_id")
      .primaryKey()
      .references(() => workspacesTable.id, {
        name: "billing_settings_workspace_id_fkey",
        onDelete: "cascade",
      }),
    currency: text("currency").notNull(),
    ...metadataColumns(),
  },
  (table) => [workspacePolicy("billing_settings", table.workspaceId)]
);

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
    clientId: uuid("client_id"),
    amount: numeric("amount", { precision: 12, scale: 2 }).notNull(),
    ...metadataColumns(),
  },
  (table) => [
    workspacePolicy("hourly_rates", table.workspaceId),
    foreignKey({
      name: "hourly_rates_project_id_workspace_id_fkey",
      columns: [table.projectId, table.workspaceId],
      foreignColumns: [projectsTable.id, projectsTable.workspaceId],
    }).onDelete("cascade"),
    foreignKey({
      name: "hourly_rates_client_id_workspace_id_fkey",
      columns: [table.clientId, table.workspaceId],
      foreignColumns: [clientsTable.id, clientsTable.workspaceId],
    }).onDelete("cascade"),
    unique("hourly_rates_workspace_id_project_id_client_id_key")
      .on(table.workspaceId, table.projectId, table.clientId)
      .nullsNotDistinct(),
    check(
      "hourly_rates_one_target_check",
      sql`num_nonnulls(${table.projectId}, ${table.clientId}) <= 1`
    ),
  ]
);
