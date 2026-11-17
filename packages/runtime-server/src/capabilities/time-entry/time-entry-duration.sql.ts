import { timeEntriesTable } from "@recount/db";
import { sql } from "drizzle-orm";

/** How long a Time Entry lasted, in milliseconds. */
export const timeEntryDurationMillis = sql<number>`(extract(epoch from ${timeEntriesTable.stoppedAt} - ${timeEntriesTable.startedAt}) * 1000)::float8`;
