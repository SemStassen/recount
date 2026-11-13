import { sql } from "drizzle-orm";
import {
  check,
  foreignKey,
  index,
  pgTable,
  text,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

import { metadataColumns, primaryIdColumn } from "../snippets.ts";
import { clientsTable } from "./client.ts";
import { projectsTable } from "./project.ts";
import { workspaceMembersTable } from "./workspace-member.ts";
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

/** Links between Workspace Members and the people in provider sources. A link does not depend on credentials or Connected Integrations. */
export const workspaceMemberLinksTable = pgTable(
  "workspace_member_links",
  {
    ...primaryIdColumn(),
    workspaceId: uuid("workspace_id")
      .references(() => workspacesTable.id, {
        name: "workspace_member_links_workspace_id_fkey",
        onDelete: "cascade",
      })
      .notNull(),
    workspaceMemberId: uuid("workspace_member_id").notNull(),
    provider: text("provider").notNull(),
    externalScopeId: text("external_scope_id").notNull(),
    externalPersonId: text("external_person_id").notNull(),
    // The email the source had for this person. An Inactive Member without a User is claimed with it.
    email: text("email"),
    ...metadataColumns(),
  },
  (table) => [
    foreignKey({
      name: "workspace_member_links_workspace_member_id_workspace_id_fkey",
      columns: [table.workspaceMemberId, table.workspaceId],
      foreignColumns: [
        workspaceMembersTable.id,
        workspaceMembersTable.workspaceId,
      ],
    }).onDelete("cascade"),
    index("workspace_member_links_workspace_member_id_workspace_id_idx").on(
      table.workspaceMemberId,
      table.workspaceId
    ),
    index("workspace_member_links_workspace_id_email_idx").on(
      table.workspaceId,
      table.email
    ),
    uniqueIndex("workspace_member_links_workspace_source_key").on(
      table.workspaceId,
      table.provider,
      table.externalScopeId,
      table.externalPersonId
    ),
    // Lookups compare with a lowercase EmailAddress.
    check(
      "workspace_member_links_email_lowercase_check",
      sql`${table.email} = lower(${table.email})`
    ),
  ]
);
