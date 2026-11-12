import { Database, timeEntriesTable } from "@recount/db";
import {
  TimeEntryNotFoundError,
  timeEntryScope,
} from "@recount/domain/time-entry";
import type { TimeEntry } from "@recount/domain/time-entry";
import { TimeEntryRow } from "@recount/domain/time-entry/ports";
import { TimeEntryId, WorkspaceActor } from "@recount/kernel";
import { and, eq, gt, lt } from "drizzle-orm";
import type { DateTime } from "effect";
import { Context, Effect, Layer, Schema } from "effect";
import { SqlSchema } from "effect/sql";

import { timeEntriesInScope } from "./time-entry-scope.sql.ts";

interface TimeEntryQueriesShape {
  readonly getById: (
    id: TimeEntryId
  ) => Effect.Effect<TimeEntry, TimeEntryNotFoundError>;
  /** The actor's Time Entries that overlap [start, end). */
  readonly list: (range: {
    readonly start: DateTime.Utc;
    readonly end: DateTime.Utc;
  }) => Effect.Effect<ReadonlyArray<TimeEntry>>;
}

export class TimeEntryQueries extends Context.Service<
  TimeEntryQueries,
  TimeEntryQueriesShape
>()("@recount/runtime-server/time-entry/TimeEntryQueries") {
  static readonly layer = Layer.effect(
    TimeEntryQueries,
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

      return TimeEntryQueries.of({
        getById: Effect.fn("TimeEntryQueries.getById")(function* (id) {
          return yield* getTimeEntryById(id).pipe(
            Effect.orDie,
            Effect.flatMap(
              Effect.fromOption(
                () => new TimeEntryNotFoundError({ timeEntryId: id })
              )
            )
          );
        }),
        list: Effect.fn("TimeEntryQueries.list")(function* (range) {
          return yield* listTimeEntriesInRange(range).pipe(Effect.orDie);
        }),
      });
    })
  );
}
