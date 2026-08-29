import { Database, timeEntriesTable } from "@recount/db";
import { RepositoryError, WorkspaceActor } from "@recount/kernel";
import {
  isTimer,
  timeEntryFromRow,
  TimeEntryRow,
} from "@recount/time-tracking";
import type { Timer } from "@recount/time-tracking";
import { and, eq, isNull } from "drizzle-orm";
import { Context, Effect, Layer, Option, Schema } from "effect";
import { SqlSchema } from "effect/unstable/sql";

import { mapSqlSchemaErrors } from "../sql-errors.ts";

interface TimeTrackingQueriesShape {
  readonly getActiveTimer: () => Effect.Effect<
    Option.Option<Timer>,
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
      });
    })
  );
}
