import { Database, timeEntriesTable } from "@recount/db";
import {
  TimeEntryNotFoundError,
  timeEntryScope,
} from "@recount/domain/time-tracking";
import type { CompletedTimeEntry, Timer } from "@recount/domain/time-tracking";
import {
  CompletedTimeEntryRow,
  TimerRow,
} from "@recount/domain/time-tracking/ports";
import { TimeEntryId, WorkspaceActor } from "@recount/kernel";
import { and, eq, gt, isNull, isNotNull, lt } from "drizzle-orm";
import type { DateTime, Option } from "effect";
import { Context, Effect, Layer, Schema } from "effect";
import { SqlSchema } from "effect/sql";

import { timeEntriesInScope } from "./time-entry-scope.sql.ts";

interface TimeTrackingQueriesShape {
  readonly findActiveTimer: Effect.Effect<Option.Option<Timer>>;
  readonly getTimeEntry: (
    id: TimeEntryId
  ) => Effect.Effect<CompletedTimeEntry, TimeEntryNotFoundError>;
  /** The actor's Completed Time Entries that overlap [start, end). */
  readonly listTimeEntries: (range: {
    readonly start: DateTime.Utc;
    readonly end: DateTime.Utc;
  }) => Effect.Effect<ReadonlyArray<CompletedTimeEntry>>;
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

      const scope = timeEntryScope(workspaceActor);

      const findActiveTimer = SqlSchema.findOneOption({
        Request: Schema.Void,
        Result: TimerRow,
        execute: () =>
          database.drizzle
            .select()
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
                timeEntriesInScope(scope),
                isNotNull(timeEntriesTable.stoppedAt)
              )
            )
            .limit(1)
            .execute(),
      });

      const listCompletedTimeEntries = SqlSchema.findAll({
        Request: Schema.Struct({
          start: Schema.DateTimeUtcFromDate,
          end: Schema.DateTimeUtcFromDate,
        }),
        Result: CompletedTimeEntryRow,
        execute: ({ start, end }) =>
          database.drizzle
            .select()
            .from(timeEntriesTable)
            .where(
              and(
                eq(timeEntriesTable.workspaceId, workspaceActor.workspaceId),
                eq(
                  timeEntriesTable.workspaceMemberId,
                  workspaceActor.workspaceMemberId
                ),
                lt(timeEntriesTable.startedAt, end),
                // Leaves out the running Timer too: it has no stoppedAt.
                gt(timeEntriesTable.stoppedAt, start)
              )
            )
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
        listTimeEntries: Effect.fn("TimeTrackingQueries.listTimeEntries")(
          function* (range) {
            return yield* listCompletedTimeEntries(range).pipe(Effect.orDie);
          }
        ),
      });
    })
  );
}
