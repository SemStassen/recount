import { pgTable, text, uuid } from "drizzle-orm/pg-core";

import { metadataColumns, primaryIdColumn } from "../snippets.ts";
import { projectsTable } from "./project.ts";
import { workspacesTable } from "./workspace.ts";

export const integrationsTable = pgTable("integrations", {
  ...primaryIdColumn(),
  // References
  workspaceId: uuid("workspace_id")
    .references(() => workspacesTable.id, { onDelete: "cascade" })
    .notNull(),
  provider: text().notNull(),
});

export const integrationCredentialsTable = pgTable("integration_credentials", {
  ...primaryIdColumn(),
  // References
  workspaceId: uuid("workspace_id")
    .references(() => workspacesTable.id, { onDelete: "cascade" })
    .notNull(),
  integrationId: uuid("integration")
    .references(() => integrationsTable.id, { onDelete: "cascade" })
    .notNull(),
});

export const projectIntegrationsTable = pgTable("project_integrations", {
  ...primaryIdColumn(),
  // References
  workspaceId: uuid("workspace_id")
    .references(() => workspacesTable.id, { onDelete: "cascade" })
    .notNull(),
  projectId: uuid("project_id")
    .references(() => projectsTable.id, {
      onDelete: "cascade",
    })
    .notNull(),
  integrationId: uuid("integration_id")
    .references(() => integrationsTable.id, {
      onDelete: "cascade",
    })
    .notNull(),
  // Columns
  externalProjectId: text().notNull(),
  ...metadataColumns(),
});
