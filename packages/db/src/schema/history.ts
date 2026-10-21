import {
  bigint,
  foreignKey,
  index,
  jsonb,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

import { workspaceMembersTable } from "./workspace-member.ts";
import { workspacesTable } from "./workspace.ts";

/** Append-only record of changes to entities whose domain keeps a history. */
export const historyEntriesTable = pgTable(
  "history_entries",
  {
    position: bigint("position", { mode: "number" })
      .primaryKey()
      .generatedAlwaysAsIdentity(),
    // References
    workspaceId: uuid("workspace_id")
      .references(() => workspacesTable.id, {
        name: "history_entries_workspace_id_fkey",
        onDelete: "cascade",
      })
      .notNull(),
    /** Null when the change has no member behind it, such as an import. */
    workspaceMemberId: uuid("workspace_member_id"),
    // Columns
    entityType: text("entity_type").notNull(),
    entityId: uuid("entity_id").notNull(),
    change: jsonb("change").notNull(),
    occurredAt: timestamp("occurred_at", {
      withTimezone: true,
      precision: 3,
    })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    // Cross-tenant workspace member reference. Removing a member must not erase their part of the history.
    foreignKey({
      name: "history_entries_workspace_member_id_workspace_id_fkey",
      columns: [table.workspaceMemberId, table.workspaceId],
      foreignColumns: [
        workspaceMembersTable.id,
        workspaceMembersTable.workspaceId,
      ],
    }).onDelete("no action"),
    index("history_entries_entity_type_entity_id_position_idx").on(
      table.entityType,
      table.entityId,
      table.position
    ),
  ]
);
