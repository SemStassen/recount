import {
  foreignKey,
  integer,
  pgTable,
  text,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

import { metadataColumns, primaryIdColumn } from "../snippets.ts";
import { projectsTable } from "./project.ts";
import { workspacesTable } from "./workspace.ts";

export const integrationsTable = pgTable(
  "integrations",
  {
    ...primaryIdColumn(),
    // References
    workspaceId: uuid("workspace_id")
      .references(() => workspacesTable.id, { onDelete: "cascade" })
      .notNull(),
    // Columns
    provider: text("provider").notNull(),
    externalAccountId: text("external_account_id").notNull(),
    ...metadataColumns(),
  },
  (table) => [
    uniqueIndex("integrations_id_workspace_id_key").on(
      table.id,
      table.workspaceId
    ),
  ]
);

/** Encrypted provider-specific credentials. Never return this table in queries. */
export const integrationCredentialsTable = pgTable(
  "integration_credentials",
  {
    ...primaryIdColumn(),
    // References
    workspaceId: uuid("workspace_id")
      .references(() => workspacesTable.id, { onDelete: "cascade" })
      .notNull(),
    integrationId: uuid("integration_id").notNull(),
    // Columns
    encryptedPayload: text("encrypted_payload").notNull(),
    keyVersion: integer("key_version").notNull(),
    ...metadataColumns(),
  },
  (table) => [
    foreignKey({
      name: "integration_credentials_integration_id_workspace_id_fkey",
      columns: [table.integrationId, table.workspaceId],
      foreignColumns: [integrationsTable.id, integrationsTable.workspaceId],
    }).onDelete("cascade"),
    uniqueIndex("integration_credentials_integration_id_workspace_id_key").on(
      table.integrationId,
      table.workspaceId
    ),
  ]
);

export const projectIntegrationsTable = pgTable(
  "project_integrations",
  {
    ...primaryIdColumn(),
    // References
    workspaceId: uuid("workspace_id")
      .references(() => workspacesTable.id, { onDelete: "cascade" })
      .notNull(),
    projectId: uuid("project_id").notNull(),
    integrationId: uuid("integration_id").notNull(),
    // Columns
    externalProjectId: text("external_project_id").notNull(),
    ...metadataColumns(),
  },
  (table) => [
    foreignKey({
      name: "project_integrations_project_id_workspace_id_fkey",
      columns: [table.projectId, table.workspaceId],
      foreignColumns: [projectsTable.id, projectsTable.workspaceId],
    }).onDelete("cascade"),
    foreignKey({
      name: "project_integrations_integration_id_workspace_id_fkey",
      columns: [table.integrationId, table.workspaceId],
      foreignColumns: [integrationsTable.id, integrationsTable.workspaceId],
    }).onDelete("cascade"),
    uniqueIndex(
      "project_integrations_integration_id_external_project_id_key"
    ).on(table.integrationId, table.externalProjectId),
  ]
);
