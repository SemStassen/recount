import {
  foreignKey,
  index,
  pgTable,
  text,
  uniqueIndex,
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

/** Links between Projects and provider sources. A link does not depend on credentials or Connected Integrations. */
export const projectLinksTable = pgTable(
  "project_links",
  {
    ...primaryIdColumn(),
    workspaceId: uuid("workspace_id")
      .references(() => workspacesTable.id, {
        name: "project_links_workspace_id_fkey",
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
    workspacePolicy("project_links", table.workspaceId),
    foreignKey({
      name: "project_links_project_id_workspace_id_fkey",
      columns: [table.projectId, table.workspaceId],
      foreignColumns: [projectsTable.id, projectsTable.workspaceId],
    }).onDelete("cascade"),
    uniqueIndex("project_links_project_id_workspace_id_key").on(
      table.projectId,
      table.workspaceId
    ),
    uniqueIndex("project_links_workspace_source_key").on(
      table.workspaceId,
      table.provider,
      table.externalScopeId,
      table.externalProjectId
    ),
  ]
);

/** Links between Clients and provider sources. A link does not depend on credentials or Connected Integrations. */
export const clientLinksTable = pgTable(
  "client_links",
  {
    ...primaryIdColumn(),
    workspaceId: uuid("workspace_id")
      .references(() => workspacesTable.id, {
        name: "client_links_workspace_id_fkey",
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
    workspacePolicy("client_links", table.workspaceId),
    foreignKey({
      name: "client_links_client_id_workspace_id_fkey",
      columns: [table.clientId, table.workspaceId],
      foreignColumns: [clientsTable.id, clientsTable.workspaceId],
    }).onDelete("cascade"),
    index("client_links_client_id_workspace_id_idx").on(
      table.clientId,
      table.workspaceId
    ),
    uniqueIndex("client_links_workspace_source_key").on(
      table.workspaceId,
      table.provider,
      table.externalScopeId,
      table.externalClientId
    ),
  ]
);
