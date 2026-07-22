import { pgTable, uuid } from "drizzle-orm/pg-core";

import { primaryIdColumn, metadataColumns } from "../snippets";
import { usersTable } from "./identity";
import { workspacesTable } from "./workspace";

export const workspaceMembersTable = pgTable("workspace_members", {
  ...primaryIdColumn(),
  // References
  userId: uuid("user_id")
    .references(() => usersTable.id, { onDelete: "cascade" })
    .notNull(),
  workspaceId: uuid("workspace_id")
    .references(() => workspacesTable.id, { onDelete: "cascade" })
    .notNull(),
  // Columns
  ...metadataColumns(),
});
