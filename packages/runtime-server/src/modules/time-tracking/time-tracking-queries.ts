import { Database, timeEntriesTable } from "@recount/db";
import { RepositoryError, TimeEntryId, WorkspaceActor } from "@recount/kernel";
import {
  isCompletedTimeEntry,
  isTimer,
  TimeEntryNotFoundError,
} from "@recount/modules/time-tracking";
import type { CompletedTimeEntry, Timer } from "@recount/modules/time-tracking";
import {
  timeEntryFromRow,
  TimeEntryRow,
} from "@recount/modules/time-tracking/composition";
import { and, eq, isNull, isNotNull } from "drizzle-orm";
import { Context, Effect, Layer, Option, Schema } from "effect";
import { SqlSchema } from "effect/sql";

import { mapSqlSchemaErrors, mapFindOneErrors } from "#shared/sql-errors.ts";

interface TimeTrackingQueriesShape {
  readonly getActiveTimer: () => Effect.Effect<
    Option.Option<Timer>,
    RepositoryError.Unexpected
  >;
  readonly getTimeEntry: (
    id: TimeEntryId
  ) => Effect.Effect<
    CompletedTimeEntry,
    TimeEntryNotFoundError | RepositoryError.Unexpected
  >;
  readonly listTimeEntries: () => Effect.Effect<
    Array<CompletedTimeEntry>,
    RepositoryError.Unexpected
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

      return TimeTrackingQueries.of({
        getActiveTimer: Effect.fn("TimeTrackingQueries.getActiveTimer")(
          function* () {
            const maybeRow = yield* findActiveTimer().pipe(mapSqlSchemaErrors);

            if (Option.isNone(maybeRow)) {
              return Option.none();
            }

            const timeEntry = timeEntryFromRow(maybeRow.value);

            if (!isTimer(timeEntry)) {
              return yield* new RepositoryError.Unexpected({
                cause: "getActiveTimer returned a completed time entry",
              });
            }

            return Option.some(timeEntry);
          }
        ),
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
              return yield* new RepositoryError.Unexpected({
                cause: "getTimeEntry returned an active timer",
              });
            }

            return timeEntry;
          }
        ),
        listTimeEntries: Effect.fn("TimeTrackingQueries.listTimeEntries")(
          function* () {
            const rows =
              yield* listCompletedTimeEntries().pipe(mapSqlSchemaErrors);

            return yield* Effect.forEach(
              rows,
              (row) => {
                const timeEntry = timeEntryFromRow(row);

                if (!isCompletedTimeEntry(timeEntry)) {
                  return Effect.fail(
                    new RepositoryError.Unexpected({
                      cause: "listTimeEntries returned an active timer",
                    })
                  );
                }

                return Effect.succeed(timeEntry);
              },
              { concurrency: "unbounded" }
            );
          }
        ),
      });
    })
  );
}
