import { pgTable, text } from "drizzle-orm/pg-core";

import { primaryIdColumn, metadataColumns } from "../snippets.ts";

export const workspacesTable = pgTable("workspaces", {
  ...primaryIdColumn(),
  name: text("name").notNull(),
  slug: text("slug").notNull().unique("workspaces_slug_key"),
  avatarKey: text("avatar_key"),
  ...metadataColumns(),
});
