import { Database, timeEntriesTable } from "@recount/db";
import {
  TimeEntryNotFoundError,
  timeEntryScope,
} from "@recount/domain/time-tracking";
import type { TimeEntry } from "@recount/domain/time-tracking";
import { TimeEntryRow } from "@recount/domain/time-tracking/ports";
import { TimeEntryId, WorkspaceActor } from "@recount/kernel";
import { and, eq } from "drizzle-orm";
import { Context, Effect, Layer, Schema } from "effect";
import { SqlSchema } from "effect/sql";

import { timeEntriesInScope } from "./time-entry-scope.sql.ts";

interface TimeTrackingQueriesShape {
  readonly getTimeEntry: (
    id: TimeEntryId
  ) => Effect.Effect<TimeEntry, TimeEntryNotFoundError>;
  readonly listTimeEntries: Effect.Effect<ReadonlyArray<TimeEntry>>;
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

      const listTimeEntries = SqlSchema.findAll({
        Request: Schema.Void,
        Result: TimeEntryRow,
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
                )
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
        listTimeEntries: listTimeEntries().pipe(
          Effect.orDie,
          Effect.withSpan("TimeTrackingQueries.listTimeEntries")
        ),
      });
    })
  );
}
