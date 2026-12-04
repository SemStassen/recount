import { sql } from "drizzle-orm";
import { uuid, timestamp } from "drizzle-orm/pg-core";

export const primaryIdColumn = () => ({
  id: uuid("id")
    .primaryKey()
    .default(sql`uuidv7()`),
});

export const createdAtColumn = () => ({
  createdAt: timestamp("created_at", {
    withTimezone: true,
    precision: 0,
  })
    .defaultNow()
    .notNull(),
});

export const metadataColumns = () => ({
  ...createdAtColumn(),
  updatedAt: timestamp("updated_at", {
    withTimezone: true,
    precision: 0,
  })
    .defaultNow()
    // oxlint-disable-next-line effecttsgo/global-date -- Drizzle runs this hook outside Effect.
    .$onUpdate(() => new Date())
    .notNull(),
});
