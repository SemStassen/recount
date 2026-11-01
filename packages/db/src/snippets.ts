import { sql } from "drizzle-orm";
import { uuid, timestamp } from "drizzle-orm/pg-core";

export const primaryIdColumn = () => ({
  id: uuid("id")
    .primaryKey()
    .default(sql`uuidv7()`),
});

export const metadataColumns = () => ({
  createdAt: timestamp("created_at", {
    withTimezone: true,
    precision: 0,
  })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp("updated_at", {
    withTimezone: true,
    precision: 0,
  })
    .defaultNow()
    // oxlint-disable-next-line effecttsgo/global-date -- Drizzle runs this hook outside Effect.
    .$onUpdate(() => new Date())
    .notNull(),
});
