import { pgTable, text } from "drizzle-orm/pg-core";

import { primaryIdColumn, metadataColumns } from "../snippets.ts";

export const workspacesTable = pgTable("workspaces", {
  ...primaryIdColumn(),
  // Columns
  name: text("name").notNull(),
  slug: text("slug").notNull().unique("workspaces_slug_key"),
  ...metadataColumns(),
});
