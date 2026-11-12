import { Database, timeEntriesTable } from "@recount/db";
import type { Activity } from "@recount/domain/activity";
import type { Project } from "@recount/domain/project";
import { CompletedTimeEntry } from "@recount/domain/time-tracking";
import { CompletedTimeEntryRow } from "@recount/domain/time-tracking/ports";
import { generateUuid, TimeEntryId, Transaction } from "@recount/kernel";
import { Effect, Schema } from "effect";
import type { DateTime } from "effect";

import type { WorkspaceMemberSeed } from "./workspace-member.ts";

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
  const transaction = yield* Transaction;

  const timeEntry = CompletedTimeEntry.make({
    id: TimeEntryId.make(generateUuid()),
    workspaceMemberId: member.activeWorkspaceMember.id,
    projectId: project?.id ?? null,
    activityId: activity?.id ?? null,
    startedAt,
    stoppedAt,
    notes: "",
  });

  const row = yield* Schema.encodeEffect(CompletedTimeEntryRow)(timeEntry).pipe(
    Effect.orDie
  );

  yield* transaction.withTransaction(member.actor.workspaceId)(
    database.drizzle
      .insert(timeEntriesTable)
      .values({ ...row, workspaceId: member.actor.workspaceId })
      .execute()
  );

  return timeEntry;
});
