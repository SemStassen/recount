import { timeEntriesTable } from "@recount/db";
import type { Database } from "@recount/db";
import { ProjectId, WorkspaceMemberId } from "@recount/kernel";
import type { WorkspaceId } from "@recount/kernel";
import { and, eq, isNotNull } from "drizzle-orm";
import { Schema } from "effect";
import { SqlSchema } from "effect/sql";

const ProjectTimeEntryRow = Schema.Struct({
  workspaceMemberId: WorkspaceMemberId,
  projectId: ProjectId,
  startedAt: Schema.DateTimeUtcFromDate,
  stoppedAt: Schema.DateTimeUtcFromDate,
});

/**
 * Every Time Entry on a Project in the Workspace, of every Workspace Member. For reads that sum or
 * split Project time; the caller checks its own permission.
 */
export function makeListProjectTimeEntries(
  database: Database["Service"],
  workspaceId: WorkspaceId
) {
  return SqlSchema.findAll({
    Request: Schema.Void,
    Result: ProjectTimeEntryRow,
    execute: () =>
      database.drizzle
        .select({
          workspaceMemberId: timeEntriesTable.workspaceMemberId,
          projectId: timeEntriesTable.projectId,
          startedAt: timeEntriesTable.startedAt,
          stoppedAt: timeEntriesTable.stoppedAt,
        })
        .from(timeEntriesTable)
        .where(
          and(
            eq(timeEntriesTable.workspaceId, workspaceId),
            isNotNull(timeEntriesTable.projectId)
          )
        )
        .execute(),
  });
}
