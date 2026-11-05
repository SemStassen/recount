import {
  Database,
  timeEntriesTable,
  DatabaseScope,
  withDatabaseScope,
} from "@recount/db";
import type { Activity } from "@recount/domain/activity";
import type { Project } from "@recount/domain/project";
import { CompletedTimeEntry } from "@recount/domain/time-tracking";
import { CompletedTimeEntryRow } from "@recount/domain/time-tracking/ports";
import { generateUuid, TimeEntryId } from "@recount/kernel";
import type { WorkspaceId } from "@recount/kernel";
import { Effect, Schema } from "effect";
import type { DateTime } from "effect";

import type { WorkspaceMemberSeed } from "./workspace-member.ts";

/** Store a completed Time Entry owned by a seeded member, in that member's Workspace. */
export const seedCompletedTimeEntry = Effect.fnUntraced(function* ({
  member,
  project,
  activity,
  startedAt,
  stoppedAt,
}: {
  readonly member: WorkspaceMemberSeed;
  readonly project?: Project;
  readonly activity?: Activity;
  readonly startedAt: DateTime.Utc;
  readonly stoppedAt: DateTime.Utc;
}) {
  const database = yield* Database;

  const timeEntry = CompletedTimeEntry.make({
    id: TimeEntryId.make(generateUuid()),
    workspaceMemberId: member.member.id,
    projectId: project?.id ?? null,
    activityId: activity?.id ?? null,
    startedAt,
    stoppedAt,
  });

  const row = yield* Schema.encodeEffect(CompletedTimeEntryRow)(timeEntry).pipe(
    Effect.orDie
  );

  yield* database.drizzle
    .insert(timeEntriesTable)
    .values({
      id: row.id,
      workspaceId: member.actor.workspaceId,
      workspaceMemberId: row.workspaceMemberId,
      projectId: row.projectId,
      activityId: row.activityId,
      startedAt: row.startedAt,
      stoppedAt: row.stoppedAt,
    } satisfies typeof CompletedTimeEntryRow.Encoded & {
      readonly workspaceId: WorkspaceId;
    })
    .execute()
    .pipe(
      withDatabaseScope(
        DatabaseScope.cases.Workspace.make({
          workspaceId: member.actor.workspaceId,
        })
      )
    );

  return timeEntry;
});
