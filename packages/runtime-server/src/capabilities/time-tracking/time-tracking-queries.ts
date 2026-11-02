import { Database, timeEntriesTable } from "@recount/db";
import { TimeEntryNotFoundError } from "@recount/domain/time-tracking";
import type { CompletedTimeEntry, Timer } from "@recount/domain/time-tracking";
import {
  CompletedTimeEntryRow,
  TimerRow,
} from "@recount/domain/time-tracking/ports";
import {
  ActivityId,
  ProjectId,
  TimeEntryId,
  WorkspaceActor,
} from "@recount/kernel";
import { and, count, eq, gte, isNull, isNotNull, lt, sql } from "drizzle-orm";
import type { DateTime, Option } from "effect";
import { Context, Duration, Effect, Layer, Schema } from "effect";
import { SqlSchema } from "effect/sql";

interface TimeTrackingQueriesShape {
  readonly findActiveTimer: Effect.Effect<Option.Option<Timer>>;
  readonly getTimeEntry: (
    id: TimeEntryId
  ) => Effect.Effect<CompletedTimeEntry, TimeEntryNotFoundError>;
  readonly listTimeEntries: Effect.Effect<Array<CompletedTimeEntry>>;
  // A Time Entry counts whole in the period it starts in.
  readonly listTimeEntryTotals: (range: {
    readonly start: DateTime.Utc;
    readonly end: DateTime.Utc;
  }) => Effect.Effect<
    Array<{
      readonly projectId: ProjectId | null;
      readonly activityId: ActivityId | null;
      readonly duration: Duration.Duration;
      readonly timeEntryCount: number;
    }>
  >;
}

/** Caller-facing time-tracking reads for one trusted workspace actor. */
export class TimeTrackingQueries extends Context.Service<
  TimeTrackingQueries,
  TimeTrackingQueriesShape
>()("@recount/runtime-server/time-tracking/TimeTrackingQueries") {
  static readonly layer = Layer.effect(
    TimeTrackingQueries,
    Effect.gen(function* () {
      const database = yield* Database;
      const workspaceActor = yield* WorkspaceActor;

      const findActiveTimer = SqlSchema.findOneOption({
        Request: Schema.Void,
        Result: TimerRow,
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

      const getCompletedTimeEntry = SqlSchema.findOneOption({
        Request: TimeEntryId,
        Result: CompletedTimeEntryRow,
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
        Result: CompletedTimeEntryRow,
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
          start: Schema.DateTimeUtcFromDate,
          end: Schema.DateTimeUtcFromDate,
        }),
        Result: Schema.Struct({
          projectId: Schema.NullOr(ProjectId),
          activityId: Schema.NullOr(ActivityId),
          durationSeconds: Schema.Int,
          timeEntryCount: Schema.Int,
        }),
        execute: ({ start, end }) =>
          database.drizzle
            .select({
              projectId: timeEntriesTable.projectId,
              activityId: timeEntriesTable.activityId,
              // Stored instants have whole-second precision.
              durationSeconds: sql<number>`extract(epoch from sum(${timeEntriesTable.stoppedAt} - ${timeEntriesTable.startedAt}))::integer`,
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
                gte(timeEntriesTable.startedAt, start),
                lt(timeEntriesTable.startedAt, end)
              )
            )
            .groupBy(timeEntriesTable.projectId, timeEntriesTable.activityId)
            .execute(),
      });

      return TimeTrackingQueries.of({
        findActiveTimer: findActiveTimer().pipe(
          Effect.orDie,
          Effect.withSpan("TimeTrackingQueries.findActiveTimer")
        ),
        getTimeEntry: Effect.fn("TimeTrackingQueries.getTimeEntry")(
          function* (id) {
            return yield* getCompletedTimeEntry(id).pipe(
              Effect.orDie,
              Effect.flatMap(
                Effect.fromOption(
                  () => new TimeEntryNotFoundError({ timeEntryId: id })
                )
              )
            );
          }
        ),
        listTimeEntries: listCompletedTimeEntries().pipe(
          Effect.orDie,
          Effect.map((timeEntries) => [...timeEntries]),
          Effect.withSpan("TimeTrackingQueries.listTimeEntries")
        ),
        listTimeEntryTotals: Effect.fn(
          "TimeTrackingQueries.listTimeEntryTotals"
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
