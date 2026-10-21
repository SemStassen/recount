import { Database, timeEntriesTable } from "@recount/db";
import {
  isCompletedTimeEntry,
  isTimer,
  TimeEntryNotFoundError,
} from "@recount/domain/time-tracking";
import type { CompletedTimeEntry, Timer } from "@recount/domain/time-tracking";
import {
  timeEntryFromRow,
  TimeEntryRow,
} from "@recount/domain/time-tracking/ports";
import {
  ActivityId,
  ProjectId,
  TimeEntryId,
  WorkspaceActor,
} from "@recount/kernel";
import { and, count, eq, gte, isNull, isNotNull, lt, sql } from "drizzle-orm";
import type { DateTime } from "effect";
import { Context, Duration, Effect, Layer, Option, Schema } from "effect";
import { SqlSchema } from "effect/sql";

import { mapFindOneErrors } from "#shared/sql-errors.ts";

/** Completed Time Entries that started in `[startedFrom, startedBefore)`. */
interface TimeEntryRange {
  readonly startedFrom: DateTime.Utc;
  readonly startedBefore: DateTime.Utc;
}

/** Time recorded on one Project and Activity pair within a range. */
interface TimeEntryTotal {
  readonly projectId: ProjectId | null;
  readonly activityId: ActivityId | null;
  readonly duration: Duration.Duration;
  readonly timeEntryCount: number;
}

interface TimeTrackingQueriesShape {
  readonly getActiveTimer: Effect.Effect<Option.Option<Timer>>;
  readonly getTimeEntry: (
    id: TimeEntryId
  ) => Effect.Effect<CompletedTimeEntry, TimeEntryNotFoundError>;
  readonly listTimeEntries: Effect.Effect<Array<CompletedTimeEntry>>;
  readonly summarizeTimeEntries: (
    range: TimeEntryRange
  ) => Effect.Effect<Array<TimeEntryTotal>>;
}

/** Caller-facing time-tracking reads for one trusted workspace actor. */
export class TimeTrackingQueries extends Context.Service<
  TimeTrackingQueries,
  TimeTrackingQueriesShape
>()("@recount/runtime-server/TimeTrackingQueries") {
  static readonly layer = Layer.effect(
    TimeTrackingQueries,
    Effect.gen(function* () {
      const database = yield* Database;
      const workspaceActor = yield* WorkspaceActor;

      const findActiveTimer = SqlSchema.findOneOption({
        Request: Schema.Void,
        Result: TimeEntryRow,
        execute: () =>
          database.drizzle
            .select({
              id: timeEntriesTable.id,
              workspaceMemberId: timeEntriesTable.workspaceMemberId,
              projectId: timeEntriesTable.projectId,
              activityId: timeEntriesTable.activityId,
              startedAt: timeEntriesTable.startedAt,
              stoppedAt: timeEntriesTable.stoppedAt,
            })
            .from(timeEntriesTable)
            .where(
              and(
                eq(timeEntriesTable.workspaceId, workspaceActor.workspaceId),
                eq(
                  timeEntriesTable.workspaceMemberId,
                  workspaceActor.workspaceMemberId
                ),
                isNull(timeEntriesTable.stoppedAt)
              )
            )
            .limit(1)
            .execute(),
      });

      const getCompletedTimeEntry = SqlSchema.findOne({
        Request: TimeEntryId,
        Result: TimeEntryRow,
        execute: (id) =>
          database.drizzle
            .select()
            .from(timeEntriesTable)
            .where(
              and(
                eq(timeEntriesTable.id, id),
                eq(timeEntriesTable.workspaceId, workspaceActor.workspaceId),
                isNotNull(timeEntriesTable.stoppedAt)
              )
            )
            .limit(1)
            .execute(),
      });

      const listCompletedTimeEntries = SqlSchema.findAll({
        Request: Schema.Void,
        Result: TimeEntryRow,
        execute: () =>
          database.drizzle
            .select({
              id: timeEntriesTable.id,
              workspaceMemberId: timeEntriesTable.workspaceMemberId,
              projectId: timeEntriesTable.projectId,
              activityId: timeEntriesTable.activityId,
              startedAt: timeEntriesTable.startedAt,
              stoppedAt: timeEntriesTable.stoppedAt,
            })
            .from(timeEntriesTable)
            .where(
              and(
                eq(timeEntriesTable.workspaceId, workspaceActor.workspaceId),
                eq(
                  timeEntriesTable.workspaceMemberId,
                  workspaceActor.workspaceMemberId
                ),
                isNotNull(timeEntriesTable.stoppedAt)
              )
            )
            .execute(),
      });

      const sumTimeEntries = SqlSchema.findAll({
        Request: Schema.Struct({
          startedFrom: Schema.DateTimeUtcFromDate,
          startedBefore: Schema.DateTimeUtcFromDate,
        }),
        Result: Schema.Struct({
          projectId: Schema.NullOr(ProjectId),
          activityId: Schema.NullOr(ActivityId),
          durationSeconds: Schema.Int,
          timeEntryCount: Schema.Int,
        }),
        execute: ({ startedFrom, startedBefore }) =>
          database.drizzle
            .select({
              projectId: timeEntriesTable.projectId,
              activityId: timeEntriesTable.activityId,
              // Stored instants have whole-second precision.
              durationSeconds: sql<number>`sum(extract(epoch from ${timeEntriesTable.stoppedAt} - ${timeEntriesTable.startedAt}))::integer`,
              timeEntryCount: count(),
            })
            .from(timeEntriesTable)
            .where(
              and(
                eq(timeEntriesTable.workspaceId, workspaceActor.workspaceId),
                eq(
                  timeEntriesTable.workspaceMemberId,
                  workspaceActor.workspaceMemberId
                ),
                isNotNull(timeEntriesTable.stoppedAt),
                gte(timeEntriesTable.startedAt, startedFrom),
                lt(timeEntriesTable.startedAt, startedBefore)
              )
            )
            .groupBy(timeEntriesTable.projectId, timeEntriesTable.activityId)
            .execute(),
      });

      return TimeTrackingQueries.of({
        getActiveTimer: Effect.gen(function* () {
          const maybeRow = yield* findActiveTimer().pipe(Effect.orDie);

          if (Option.isNone(maybeRow)) {
            return Option.none();
          }

          const timeEntry = timeEntryFromRow(maybeRow.value);

          if (!isTimer(timeEntry)) {
            return yield* Effect.die(
              new Error("getActiveTimer returned a completed time entry")
            );
          }

          return Option.some(timeEntry);
        }).pipe(Effect.withSpan("TimeTrackingQueries.getActiveTimer")),
        getTimeEntry: Effect.fn("TimeTrackingQueries.getTimeEntry")(
          function* (id) {
            const timeEntryRow = yield* getCompletedTimeEntry(id).pipe(
              mapFindOneErrors({
                onEmptyResult: () =>
                  new TimeEntryNotFoundError({ timeEntryId: id }),
              })
            );

            const timeEntry = timeEntryFromRow(timeEntryRow);

            if (!isCompletedTimeEntry(timeEntry)) {
              return yield* Effect.die(
                new Error("getTimeEntry returned an active timer")
              );
            }

            return timeEntry;
          }
        ),
        listTimeEntries: Effect.gen(function* () {
          const rows = yield* listCompletedTimeEntries().pipe(Effect.orDie);

          return yield* Effect.forEach(
            rows,
            (row) => {
              const timeEntry = timeEntryFromRow(row);

              if (!isCompletedTimeEntry(timeEntry)) {
                return Effect.die(
                  new Error("listTimeEntries returned an active timer")
                );
              }

              return Effect.succeed(timeEntry);
            },
            { concurrency: 1 }
          );
        }).pipe(Effect.withSpan("TimeTrackingQueries.listTimeEntries")),
        summarizeTimeEntries: Effect.fn(
          "TimeTrackingQueries.summarizeTimeEntries"
        )(function* (range) {
          const rows = yield* sumTimeEntries(range).pipe(Effect.orDie);

          return rows.map(({ durationSeconds, ...total }) => ({
            ...total,
            duration: Duration.seconds(durationSeconds),
          }));
        }),
      });
    })
  );
}
