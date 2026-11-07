import { timeEntriesTable } from "@recount/db";
import { hasPermission } from "@recount/kernel";
import type { WorkspaceActorShape } from "@recount/kernel";
import { and, eq } from "drizzle-orm";

/**
 * The Time Entries the actor manages: their own, or every Time Entry of the Workspace when their
 * role has `manageTimeEntries`. Writes and the point read share it, so an admin can open what they
 * can change.
 */
export const managedTimeEntries = (actor: WorkspaceActorShape) =>
  hasPermission(actor.role, "manageTimeEntries")
    ? eq(timeEntriesTable.workspaceId, actor.workspaceId)
    : and(
        eq(timeEntriesTable.workspaceId, actor.workspaceId),
        eq(timeEntriesTable.workspaceMemberId, actor.workspaceMemberId)
      );
