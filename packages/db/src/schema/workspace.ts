import {
  foreignKey,
  pgTable,
  text,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import type { ForeignKeyBuilder } from "drizzle-orm/pg-core";

import { primaryIdColumn, metadataColumns } from "../snippets.ts";

export const workspacesTable = pgTable(
  "workspaces",
  {
    ...primaryIdColumn(),
    name: text("name").notNull(),
    slug: text("slug").notNull().unique("workspaces_slug_key"),
    logoFileId: uuid("logo_file_id"),
    timeZone: text("time_zone").notNull(),
    ...metadataColumns(),
  },
  // Annotated because files reference workspaces, which makes inference circular.
  (table): Array<ForeignKeyBuilder> => [
    foreignKey({
      name: "workspaces_logo_file_id_id_fkey",
      columns: [table.logoFileId, table.id],
      // oxlint-disable-next-line eslint/no-use-before-define -- Workspaces and files reference each other; this callback runs after both exist.
      foreignColumns: [filesTable.id, filesTable.workspaceId],
    }),
  ]
);

/**
 * One row for each object in the uploads bucket, stored at `<workspace id>/<file id>`.
 * It lives here because Workspaces reference their logo File.
 */
export const filesTable = pgTable(
  "files",
  {
    ...primaryIdColumn(),
    workspaceId: uuid("workspace_id")
      .references(() => workspacesTable.id, {
        name: "files_workspace_id_fkey",
        onDelete: "cascade",
      })
      .notNull(),
    contentType: text("content_type").notNull(),
    ...metadataColumns(),
  },
  (table) => [
    uniqueIndex("files_id_workspace_id_key").on(table.id, table.workspaceId),
  ]
);
