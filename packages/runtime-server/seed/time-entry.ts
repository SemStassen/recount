import { Database, timeEntriesTable } from "@recount/db";
import type { Activity } from "@recount/domain/activity";
import type { Project } from "@recount/domain/project";
import { TimeEntry } from "@recount/domain/time-tracking";
import { TimeEntryRow } from "@recount/domain/time-tracking/ports";
import { generateUuid, TimeEntryId } from "@recount/kernel";
import { Effect, Schema } from "effect";
import type { DateTime } from "effect";

import type { WorkspaceMemberSeed } from "./workspace-member.ts";

/** Store a Time Entry owned by a seeded member, in that member's Workspace. */
export const seedTimeEntry = Effect.fnUntraced(function* ({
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

  const timeEntry = TimeEntry.make({
    id: TimeEntryId.make(generateUuid()),
    workspaceMemberId: member.member.id,
    projectId: project?.id ?? null,
    activityId: activity?.id ?? null,
    startedAt,
    stoppedAt,
    notes: "",
  });

  const row = yield* Schema.encodeEffect(TimeEntryRow)(timeEntry).pipe(
    Effect.orDie
  );

  yield* database.drizzle
    .insert(timeEntriesTable)
    .values({ ...row, workspaceId: member.actor.workspaceId })
    .execute();

  return timeEntry;
});
