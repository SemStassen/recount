import { Database, timeEntryHistoryTable } from "@recount/db";
import { TimeEntryHistoryChange } from "@recount/domain/time-tracking";
import { TimeEntryHistoryRepository } from "@recount/domain/time-tracking/ports";
import { TimeEntryId, WorkspaceActor } from "@recount/kernel";
import { Effect, Layer, Schema } from "effect";
import { SqlSchema } from "effect/sql";

const TimeEntryHistoryInsert = Schema.Struct({
  ...TimeEntryHistoryChange.fields,
  timeEntryId: TimeEntryId,
  fromStartedAt: Schema.NullOr(Schema.DateTimeUtcFromDate),
  toStartedAt: Schema.NullOr(Schema.DateTimeUtcFromDate),
  fromStoppedAt: Schema.NullOr(Schema.DateTimeUtcFromDate),
  toStoppedAt: Schema.NullOr(Schema.DateTimeUtcFromDate),
});

export const TimeEntryHistoryRepositoryPgLayer = Layer.effect(
  TimeEntryHistoryRepository,
  Effect.gen(function* () {
    const database = yield* Database;
    const workspaceActor = yield* WorkspaceActor;

    const insertHistory = SqlSchema.void({
      Request: TimeEntryHistoryInsert,
      execute: (row) =>
        database.drizzle
          .insert(timeEntryHistoryTable)
          .values({
            ...row,
            workspaceId: workspaceActor.workspaceId,
            workspaceMemberId: workspaceActor.workspaceMemberId,
          })
          .execute(),
    });

    return TimeEntryHistoryRepository.of({
      append: Effect.fn("TimeEntryHistoryRepository.append")(
        function* (timeEntryId, change) {
          return yield* insertHistory({ ...change, timeEntryId }).pipe(
            Effect.orDie
          );
        }
      ),
    });
  })
);
