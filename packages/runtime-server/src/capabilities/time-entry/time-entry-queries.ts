import { Database, timeEntriesTable } from "@recount/db";
import type { TimeEntry } from "@recount/domain/time-entry";
import { requirePermission, WorkspaceActor } from "@recount/kernel";
import type { AuthorizationError } from "@recount/kernel";
import * as TimeRange from "@recount/kernel/time-range";
import { and, eq, gt, lt } from "drizzle-orm";
import { Context, Effect, Layer } from "effect";
import { SqlSchema } from "effect/sql";

import { TimeEntryRow } from "./time-entry-row.ts";

interface TimeEntryQueriesShape {
  /**
   * The actor's Time Entries that start before `end` and stop after `start`. Unlike
   * `TimeRange.overlaps`, a zero-length entry strictly inside the range counts.
   */
  readonly list: (
    range: TimeRange.TimeRange
  ) => Effect.Effect<ReadonlyArray<TimeEntry>, AuthorizationError>;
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
        Request: TimeRange.FromDate,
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
          yield* requirePermission(workspaceActor, "time-entry:read-own");

          return yield* listTimeEntriesInRange(range).pipe(Effect.orDie);
        }),
      });
    })
  );
}
