import { timeEntriesTable } from "@recount/db";
import { TimeEntryScope, timeEntryScope } from "@recount/domain/time-tracking";
import type { WorkspaceActorShape } from "@recount/kernel";
import { and, eq } from "drizzle-orm";

/** The actor's `timeEntryScope` as a WHERE clause, together with the Workspace partition. */
export function timeEntriesInScope(actor: WorkspaceActorShape) {
  const scope = timeEntryScope(actor);

  return and(
    eq(timeEntriesTable.workspaceId, actor.workspaceId),
    TimeEntryScope.guards.WorkspaceMember(scope)
      ? eq(timeEntriesTable.workspaceMemberId, scope.workspaceMemberId)
      : undefined
  );
}
