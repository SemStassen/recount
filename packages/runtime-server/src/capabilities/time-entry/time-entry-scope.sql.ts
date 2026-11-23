import { timeEntriesTable } from "@recount/db";
import { TimeEntryScope } from "@recount/domain/time-entry";
import { eq } from "drizzle-orm";

/** A `TimeEntryScope` as a WHERE clause. The Workspace partition stays with the caller. */
export function timeEntriesInScope(scope: TimeEntryScope) {
  return TimeEntryScope.isAnyOf(["WorkspaceMember"])(scope)
    ? eq(timeEntriesTable.workspaceMemberId, scope.workspaceMemberId)
    : undefined;
}
