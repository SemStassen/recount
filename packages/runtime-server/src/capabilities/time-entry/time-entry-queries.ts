import { Database, timeEntriesTable } from "@recount/db";
import type { TimeEntry } from "@recount/domain/time-entry";
import { TimeEntryRow } from "@recount/domain/time-entry/ports";
import { WorkspaceActor } from "@recount/kernel";
import { and, eq, gt, lt } from "drizzle-orm";
import type { DateTime } from "effect";
import { Context, Effect, Layer, Schema } from "effect";
import { SqlSchema } from "effect/sql";

interface TimeEntryQueriesShape {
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
        list: Effect.fn("TimeEntryQueries.list")(function* (range) {
          return yield* listTimeEntriesInRange(range).pipe(Effect.orDie);
        }),
      });
    })
  );
}
