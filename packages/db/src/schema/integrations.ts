import {
  foreignKey,
  jsonb,
  pgTable,
  text,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

import { metadataColumns, primaryIdColumn } from "../snippets.ts";
import { projectsTable } from "./project.ts";
import { workspaceMembersTable } from "./workspace-member.ts";
import { workspacesTable } from "./workspace.ts";

export const integrationsTable = pgTable(
  "integrations",
  {
    ...primaryIdColumn(),
    // References
    workspaceId: uuid("workspace_id")
      .references(() => workspacesTable.id, {
        name: "integrations_workspace_id_fkey",
        onDelete: "cascade",
      })
      .notNull(),
    createdByWorkspaceMemberId: uuid(
      "created_by_workspace_member_id"
    ).notNull(),
    // Columns
    provider: text("provider").notNull(),
    ...metadataColumns(),
  },
  (table) => [
    // Verifies the creator belongs to the integration's workspace.
    foreignKey({
      name: "integrations_created_by_workspace_member_id_workspace_id_fkey",
      columns: [table.createdByWorkspaceMemberId, table.workspaceId],
      foreignColumns: [
        workspaceMembersTable.id,
        workspaceMembersTable.workspaceId,
      ],
    }).onDelete("restrict"),
    // Lets workspace-scoped children verify an integration belongs to their workspace.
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
      .references(() => workspacesTable.id, {
        name: "integration_credentials_workspace_id_fkey",
        onDelete: "cascade",
      })
      .notNull(),
    integrationId: uuid("integration_id").notNull(),
    // Columns
    credentials: jsonb("credentials").notNull(),
    ...metadataColumns(),
  },
  (table) => [
    // Cross-tenant integration reference.
    foreignKey({
      name: "integration_credentials_integration_id_workspace_id_fkey",
      columns: [table.integrationId, table.workspaceId],
      foreignColumns: [integrationsTable.id, integrationsTable.workspaceId],
    }).onDelete("cascade"),
    // Keeps one credential set for each integration in a workspace.
    uniqueIndex("integration_credentials_integration_id_workspace_id_key").on(
      table.integrationId,
      table.workspaceId
    ),
  ]
);

/** Durable source relationships, independent of credentials and connections. */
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
    uniqueIndex(
      "project_integrations_workspace_id_provider_external_scope_id_external_project_id_key"
    ).on(
      table.workspaceId,
      table.provider,
      table.externalScopeId,
      table.externalProjectId
    ),
  ]
);
