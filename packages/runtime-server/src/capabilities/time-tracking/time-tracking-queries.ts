import { Database, timeEntriesTable } from "@recount/db";
import { TimeEntryNotFoundError } from "@recount/domain/time-tracking";
import type { CompletedTimeEntry, Timer } from "@recount/domain/time-tracking";
import {
  CompletedTimeEntryRow,
  TimerRow,
} from "@recount/domain/time-tracking/ports";
import { TimeEntryId, WorkspaceActor } from "@recount/kernel";
import { and, eq, isNull, isNotNull } from "drizzle-orm";
import type { Option } from "effect";
import { Context, Effect, Layer, Schema } from "effect";
import { SqlSchema } from "effect/sql";

interface TimeTrackingQueriesShape {
  readonly findActiveTimer: Effect.Effect<Option.Option<Timer>>;
  readonly getTimeEntry: (
    id: TimeEntryId
  ) => Effect.Effect<CompletedTimeEntry, TimeEntryNotFoundError>;
  readonly listTimeEntries: Effect.Effect<ReadonlyArray<CompletedTimeEntry>>;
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

      const findActiveTimer = SqlSchema.findOneOption({
        Request: Schema.Void,
        Result: TimerRow,
        execute: () =>
          database.drizzle
            .select({
              id: timeEntriesTable.id,
              workspaceMemberId: timeEntriesTable.workspaceMemberId,
              projectId: timeEntriesTable.projectId,
              activityId: timeEntriesTable.activityId,
              startedAt: timeEntriesTable.startedAt,
              stoppedAt: timeEntriesTable.stoppedAt,
              notes: timeEntriesTable.notes,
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
                eq(
                  timeEntriesTable.workspaceMemberId,
                  workspaceActor.workspaceMemberId
                ),
                isNotNull(timeEntriesTable.stoppedAt)
              )
            )
            .limit(1)
            .execute(),
      });

      const listCompletedTimeEntries = SqlSchema.findAll({
        Request: Schema.Void,
        Result: CompletedTimeEntryRow,
        execute: () =>
          database.drizzle
            .select({
              id: timeEntriesTable.id,
              workspaceMemberId: timeEntriesTable.workspaceMemberId,
              projectId: timeEntriesTable.projectId,
              activityId: timeEntriesTable.activityId,
              startedAt: timeEntriesTable.startedAt,
              stoppedAt: timeEntriesTable.stoppedAt,
              notes: timeEntriesTable.notes,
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
        listTimeEntries: listCompletedTimeEntries().pipe(
          Effect.orDie,
          Effect.withSpan("TimeTrackingQueries.listTimeEntries")
        ),
      });
    })
  );
}
