import { Database, timeEntriesTable } from "@recount/db";
import { TimeEntryAggregate } from "@recount/domain/time-tracking/ports";
import { Projection } from "@recount/event-sourcing";
import { TimeEntryId } from "@recount/kernel";
import { eq } from "drizzle-orm";
import { DateTime, Effect, Match } from "effect";

/**
 * Keeps `time_entries` equal to each Time Entry's events. It runs in the
 * transaction that records them, so its unique index on running Timers also
 * guards concurrent starts.
 */
export const TimeEntriesProjection = Projection.make("TimeEntries", {
  aggregates: [TimeEntryAggregate],
  // oxlint-disable-next-line unicorn/no-array-method-this-argument -- Effect.map is not Array.map.
  handler: Effect.map(Database, ({ drizzle }) => ({ streamId, event }) => {
    const id = TimeEntryId.make(streamId);

    const update = (values: Partial<typeof timeEntriesTable.$inferInsert>) =>
      drizzle
        .update(timeEntriesTable)
        .set(values)
        .where(eq(timeEntriesTable.id, id))
        .execute();

    return Match.valueTags(event, {
      TimerStarted: (started) =>
        drizzle
          .insert(timeEntriesTable)
          .values({
            id,
            workspaceId: started.workspaceId,
            workspaceMemberId: started.workspaceMemberId,
            projectId: started.projectId,
            activityId: started.activityId,
            startedAt: DateTime.toDateUtc(started.startedAt),
          })
          .execute(),
      TimeEntryRecorded: (recorded) =>
        drizzle
          .insert(timeEntriesTable)
          .values({
            id,
            workspaceId: recorded.workspaceId,
            workspaceMemberId: recorded.workspaceMemberId,
            projectId: recorded.projectId,
            activityId: recorded.activityId,
            startedAt: DateTime.toDateUtc(recorded.startedAt),
            stoppedAt: DateTime.toDateUtc(recorded.stoppedAt),
          })
          .execute(),
      TimerStopped: ({ stoppedAt }) =>
        update({ stoppedAt: DateTime.toDateUtc(stoppedAt) }),
      TimeEntryProjectChanged: ({ projectId }) => update({ projectId }),
      TimeEntryActivityChanged: ({ activityId }) => update({ activityId }),
      TimeEntryRescheduled: ({ startedAt, stoppedAt }) =>
        update({
          startedAt: DateTime.toDateUtc(startedAt),
          stoppedAt: DateTime.toDateUtc(stoppedAt),
        }),
      TimeEntryDeleted: () =>
        drizzle
          .delete(timeEntriesTable)
          .where(eq(timeEntriesTable.id, id))
          .execute(),
    }).pipe(Effect.asVoid, Effect.orDie);
  }),
});
