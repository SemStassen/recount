import { numeric, pgTable, text } from "drizzle-orm/pg-core";

import { primaryIdColumn, metadataColumns } from "../snippets.ts";

export const workspacesTable = pgTable("workspaces", {
  ...primaryIdColumn(),
  name: text("name").notNull(),
  slug: text("slug").notNull().unique("workspaces_slug_key"),
  currency: text("currency").default("EUR").notNull(),
  hourlyRate: numeric("hourly_rate", { precision: 12, scale: 2 }),
  ...metadataColumns(),
});
