import {
  foreignKey,
  index,
  jsonb,
  pgTable,
  text,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import type { PgColumn } from "drizzle-orm/pg-core";

import { metadataColumns, primaryIdColumn } from "../snippets.ts";
import { clientsTable } from "./client.ts";
import { projectsTable } from "./project.ts";
import { workspaceMembersTable } from "./workspace-member.ts";
import { workspacesTable } from "./workspace.ts";

export const integrationsTable = pgTable(
  "integrations",
  {
    ...primaryIdColumn(),
    workspaceId: uuid("workspace_id")
      .references(() => workspacesTable.id, {
        name: "integrations_workspace_id_fkey",
        onDelete: "cascade",
      })
      .notNull(),
    createdByWorkspaceMemberId: uuid(
      "created_by_workspace_member_id"
    ).notNull(),
    provider: text("provider").notNull(),
    ...metadataColumns(),
  },
  (table) => [
    foreignKey({
      name: "integrations_created_by_workspace_member_id_workspace_id_fkey",
      columns: [table.createdByWorkspaceMemberId, table.workspaceId],
      foreignColumns: [
        workspaceMembersTable.id,
        workspaceMembersTable.workspaceId,
      ],
    }).onDelete("restrict"),
    uniqueIndex("integrations_id_workspace_id_key").on(
      table.id,
      table.workspaceId
    ),
  ]
);

/** Encrypted provider credentials. Do not return this table from queries. */
export const integrationCredentialsTable = pgTable(
  "integration_credentials",
  {
    ...primaryIdColumn(),
    workspaceId: uuid("workspace_id")
      .references(() => workspacesTable.id, {
        name: "integration_credentials_workspace_id_fkey",
        onDelete: "cascade",
      })
      .notNull(),
    integrationId: uuid("integration_id").notNull(),
    credentials: jsonb("credentials").notNull(),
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

/** Links between Projects and provider sources. A link does not depend on credentials or connections. */
export const projectIntegrationsTable = pgTable(
  "project_integrations",
  {
    ...primaryIdColumn(),
    workspaceId: uuid("workspace_id")
      .references(() => workspacesTable.id, {
        name: "project_integrations_workspace_id_fkey",
        onDelete: "cascade",
      })
      .notNull(),
    projectId: uuid("project_id").notNull(),
    provider: text("provider").notNull(),
    externalScopeId: text("external_scope_id").notNull(),
    externalProjectId: text("external_project_id").notNull(),
    ...metadataColumns(),
  },
  (table) => [
    foreignKey({
      name: "project_integrations_project_id_workspace_id_fkey",
      columns: [table.projectId, table.workspaceId],
      foreignColumns: [projectsTable.id, projectsTable.workspaceId],
    }).onDelete("cascade"),
    uniqueIndex("project_integrations_project_id_workspace_id_key").on(
      table.projectId,
      table.workspaceId
    ),
    uniqueIndex("project_integrations_workspace_source_key").on(
      table.workspaceId,
      table.provider,
      table.externalScopeId,
      table.externalProjectId
    ),
  ]
);

// One list for the unique index and every ON CONFLICT target, so the two can't drift apart.
const clientIntegrationSource = (
  table: Record<
    "workspaceId" | "provider" | "externalScopeId" | "externalClientId",
    PgColumn
  >
) =>
  [
    table.workspaceId,
    table.provider,
    table.externalScopeId,
    table.externalClientId,
  ] as const;

/** Links between Clients and provider sources. A link does not depend on credentials or connections. */
export const clientIntegrationsTable = pgTable(
  "client_integrations",
  {
    ...primaryIdColumn(),
    workspaceId: uuid("workspace_id")
      .references(() => workspacesTable.id, {
        name: "client_integrations_workspace_id_fkey",
        onDelete: "cascade",
      })
      .notNull(),
    clientId: uuid("client_id").notNull(),
    provider: text("provider").notNull(),
    externalScopeId: text("external_scope_id").notNull(),
    externalClientId: text("external_client_id").notNull(),
    ...metadataColumns(),
  },
  (table) => [
    foreignKey({
      name: "client_integrations_client_id_workspace_id_fkey",
      columns: [table.clientId, table.workspaceId],
      foreignColumns: [clientsTable.id, clientsTable.workspaceId],
    }).onDelete("cascade"),
    index("client_integrations_client_id_workspace_id_idx").on(
      table.clientId,
      table.workspaceId
    ),
    uniqueIndex("client_integrations_workspace_source_key").on(
      ...clientIntegrationSource(table)
    ),
  ]
);

export const clientIntegrationSourceKey = clientIntegrationSource(
  clientIntegrationsTable
);
