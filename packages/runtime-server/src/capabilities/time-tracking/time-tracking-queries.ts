import { Database, timeEntriesTable, timeEntryHistoryTable } from "@recount/db";
import {
  isCompletedTimeEntry,
  isTimer,
  TimeEntryHistoryChange,
  TimeEntryNotFoundError,
} from "@recount/domain/time-tracking";
import type { CompletedTimeEntry, Timer } from "@recount/domain/time-tracking";
import {
  timeEntryFromRow,
  TimeEntryRow,
} from "@recount/domain/time-tracking/ports";
import {
  TimeEntryHistoryId,
  TimeEntryId,
  WorkspaceActor,
  WorkspaceMemberId,
} from "@recount/kernel";
import { and, asc, eq, isNull, isNotNull } from "drizzle-orm";
import { Context, Effect, Layer, Option, Schema } from "effect";
import { SqlSchema } from "effect/sql";

import { mapFindOneErrors } from "#shared/sql-errors.ts";

const TimeEntryHistoryEntry = Schema.Struct({
  ...TimeEntryHistoryChange.fields,
  id: TimeEntryHistoryId,
  workspaceMemberId: Schema.NullOr(WorkspaceMemberId),
  createdAt: Schema.DateTimeUtcFromDate,
  fromStartedAt: Schema.NullOr(Schema.DateTimeUtcFromDate),
  toStartedAt: Schema.NullOr(Schema.DateTimeUtcFromDate),
  fromStoppedAt: Schema.NullOr(Schema.DateTimeUtcFromDate),
  toStoppedAt: Schema.NullOr(Schema.DateTimeUtcFromDate),
});

export type TimeEntryHistoryEntry = typeof TimeEntryHistoryEntry.Type;

interface TimeTrackingQueriesShape {
  readonly getActiveTimer: Effect.Effect<Option.Option<Timer>>;
  readonly getTimeEntry: (
    id: TimeEntryId
  ) => Effect.Effect<CompletedTimeEntry, TimeEntryNotFoundError>;
  readonly listTimeEntries: Effect.Effect<Array<CompletedTimeEntry>>;
  /** Every recorded change to a Time Entry in this Workspace, oldest first, including deleted ones. */
  readonly getTimeEntryHistory: (
    id: TimeEntryId
  ) => Effect.Effect<
    ReadonlyArray<TimeEntryHistoryEntry>,
    TimeEntryNotFoundError
  >;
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

      const listTimeEntryHistory = SqlSchema.findAll({
        Request: TimeEntryId,
        Result: TimeEntryHistoryEntry,
        execute: (id) =>
          database.drizzle
            .select({
              id: timeEntryHistoryTable.id,
              workspaceMemberId: timeEntryHistoryTable.workspaceMemberId,
              createdAt: timeEntryHistoryTable.createdAt,
              kind: timeEntryHistoryTable.kind,
              fromProjectId: timeEntryHistoryTable.fromProjectId,
              toProjectId: timeEntryHistoryTable.toProjectId,
              fromActivityId: timeEntryHistoryTable.fromActivityId,
              toActivityId: timeEntryHistoryTable.toActivityId,
              fromStartedAt: timeEntryHistoryTable.fromStartedAt,
              toStartedAt: timeEntryHistoryTable.toStartedAt,
              fromStoppedAt: timeEntryHistoryTable.fromStoppedAt,
              toStoppedAt: timeEntryHistoryTable.toStoppedAt,
            })
            .from(timeEntryHistoryTable)
            .where(
              and(
                eq(
                  timeEntryHistoryTable.workspaceId,
                  workspaceActor.workspaceId
                ),
                eq(timeEntryHistoryTable.timeEntryId, id)
              )
            )
            .orderBy(
              asc(timeEntryHistoryTable.createdAt),
              asc(timeEntryHistoryTable.id)
            )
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
        getTimeEntryHistory: Effect.fn(
          "TimeTrackingQueries.getTimeEntryHistory"
        )(function* (id) {
          const entries = yield* listTimeEntryHistory(id).pipe(Effect.orDie);

          if (entries.length === 0) {
            return yield* new TimeEntryNotFoundError({ timeEntryId: id });
          }

          return entries;
        }),
      });
    })
  );
}
