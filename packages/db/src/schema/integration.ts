import {
  foreignKey,
  jsonb,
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
    workspacePolicy("integrations", table.workspaceId),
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
    workspacePolicy("integration_credentials", table.workspaceId),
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
