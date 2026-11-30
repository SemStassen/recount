import {
  foreignKey,
  index,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

import {
  workspaceMembersTable,
  workspaceRoleEnum,
} from "./workspace-member.ts";
import { workspacesTable } from "./workspace.ts";

export const idempotentResponsesTable = pgTable(
  "idempotent_responses",
  {
    workspaceId: uuid("workspace_id")
      .references(() => workspacesTable.id, {
        name: "idempotent_responses_workspace_id_fkey",
        onDelete: "cascade",
      })
      .notNull(),
    idempotencyKey: uuid("idempotency_key").notNull(),
    workspaceMemberId: uuid("workspace_member_id").notNull(),
    workspaceRole: workspaceRoleEnum("workspace_role").notNull(),
    operation: text("operation").notNull(),
    response: jsonb("response"),
    createdAt: timestamp("created_at", { withTimezone: true, precision: 3 })
      .defaultNow()
      .notNull(),
    expiresAt: timestamp("expires_at", {
      withTimezone: true,
      precision: 3,
    }).notNull(),
  },
  (table) => [
    primaryKey({
      name: "idempotent_responses_pkey",
      columns: [table.workspaceId, table.idempotencyKey],
    }),
    foreignKey({
      name: "idempotent_responses_workspace_member_id_workspace_id_fkey",
      columns: [table.workspaceMemberId, table.workspaceId],
      foreignColumns: [
        workspaceMembersTable.id,
        workspaceMembersTable.workspaceId,
      ],
    }).onDelete("cascade"),
    index("idempotent_responses_expires_at_idx").on(table.expiresAt),
  ]
);
