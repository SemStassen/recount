import { Database, historyEntriesTable, timeEntriesTable } from "@recount/db";
import {
  isCompletedTimeEntry,
  isTimer,
  TIME_ENTRY_ENTITY_TYPE,
  TimeEntryChangeJson,
  TimeEntryNotFoundError,
} from "@recount/domain/time-tracking";
import type { CompletedTimeEntry, Timer } from "@recount/domain/time-tracking";
import {
  timeEntryFromRow,
  TimeEntryRow,
} from "@recount/domain/time-tracking/ports";
import {
  TimeEntryId,
  WorkspaceActor,
  WorkspaceMemberId,
} from "@recount/kernel";
import { and, asc, eq, isNull, isNotNull } from "drizzle-orm";
import { Context, Effect, Layer, Option, Schema } from "effect";
import { SqlSchema } from "effect/sql";

import { mapFindOneErrors } from "#shared/sql-errors.ts";

const TimeEntryHistoryEntry = Schema.Struct({
  position: Schema.Int,
  occurredAt: Schema.DateTimeUtcFromDate,
  workspaceMemberId: Schema.NullOr(WorkspaceMemberId),
  change: TimeEntryChangeJson,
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
              position: historyEntriesTable.position,
              occurredAt: historyEntriesTable.occurredAt,
              workspaceMemberId: historyEntriesTable.workspaceMemberId,
              change: historyEntriesTable.change,
            })
            .from(historyEntriesTable)
            .where(
              and(
                eq(historyEntriesTable.workspaceId, workspaceActor.workspaceId),
                eq(historyEntriesTable.entityType, TIME_ENTRY_ENTITY_TYPE),
                eq(historyEntriesTable.entityId, id)
              )
            )
            .orderBy(asc(historyEntriesTable.position))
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
