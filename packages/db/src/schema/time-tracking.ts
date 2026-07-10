import { isNull, sql } from "drizzle-orm";
import { pgTable, timestamp, uniqueIndex } from "drizzle-orm/pg-core";

import { primaryIdColumn, metadataColumns } from "../snippets";

export const trackedTimeTable = pgTable(
  "tracked_time",
  {
    ...primaryIdColumn(),
    // Columns
    startedAt: timestamp("started_at", {
      withTimezone: true,
      precision: 0,
    }).notNull(),
    stoppedAt: timestamp("stopped_at", {
      withTimezone: true,
      precision: 0,
    }),
    ...metadataColumns(),
  },
  (table) => [
    uniqueIndex("tracked_time_one_running_timer")
      .on(sql`(true)`)
      .where(isNull(table.stoppedAt)),
  ]
);
