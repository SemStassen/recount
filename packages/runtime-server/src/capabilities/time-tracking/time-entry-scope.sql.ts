import { timeEntriesTable } from "@recount/db";
import { TimeEntryScope } from "@recount/domain/time-tracking";
import { eq } from "drizzle-orm";

/** A `TimeEntryScope` as a WHERE clause. The Workspace partition stays with the caller. */
export function timeEntriesInScope(scope: TimeEntryScope) {
  return TimeEntryScope.guards.WorkspaceMember(scope)
    ? eq(timeEntriesTable.workspaceMemberId, scope.workspaceMemberId)
    : undefined;
}
