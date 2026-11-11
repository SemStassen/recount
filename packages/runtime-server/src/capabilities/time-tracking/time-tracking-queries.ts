import { Database, timeEntriesTable } from "@recount/db";
import {
  TimeEntryNotFoundError,
  timeEntryScope,
} from "@recount/domain/time-tracking";
import type { TimeEntry } from "@recount/domain/time-tracking";
import { TimeEntryRow } from "@recount/domain/time-tracking/ports";
import { TimeEntryId, WorkspaceActor } from "@recount/kernel";
import { and, eq, gt, lt } from "drizzle-orm";
import type { DateTime } from "effect";
import { Context, Effect, Layer, Schema } from "effect";
import { SqlSchema } from "effect/sql";

import { timeEntriesInScope } from "./time-entry-scope.sql.ts";

interface TimeTrackingQueriesShape {
  readonly getTimeEntry: (
    id: TimeEntryId
  ) => Effect.Effect<TimeEntry, TimeEntryNotFoundError>;
  /** The actor's Time Entries that overlap [start, end). */
  readonly listTimeEntries: (range: {
    readonly start: DateTime.Utc;
    readonly end: DateTime.Utc;
  }) => Effect.Effect<ReadonlyArray<TimeEntry>>;
}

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

      const getTimeEntryById = SqlSchema.findOneOption({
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
                timeEntriesInScope(scope)
              )
            )
            .limit(1)
            .execute(),
      });

      const listTimeEntriesInRange = SqlSchema.findAll({
        Request: Schema.Struct({
          start: Schema.DateTimeUtcFromDate,
          end: Schema.DateTimeUtcFromDate,
        }),
        Result: TimeEntryRow,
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
                gt(timeEntriesTable.stoppedAt, start)
              )
            )
            .execute(),
      });

      return TimeTrackingQueries.of({
        getTimeEntry: Effect.fn("TimeTrackingQueries.getTimeEntry")(
          function* (id) {
            return yield* getTimeEntryById(id).pipe(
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
            return yield* listTimeEntriesInRange(range).pipe(Effect.orDie);
          }
        ),
      });
    })
  );
}
