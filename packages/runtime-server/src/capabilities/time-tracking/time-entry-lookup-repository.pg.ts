import { Database, timeEntriesTable } from "@recount/db";
import { TimeEntryLookupRepository } from "@recount/domain/time-tracking";
import { TimerRow } from "@recount/domain/time-tracking/ports";
import { WorkspaceActor, WorkspaceMemberId } from "@recount/kernel";
import { and, eq, isNull } from "drizzle-orm";
import { Effect, Layer } from "effect";
import { SqlSchema } from "effect/sql";

export const timeEntryLookupRepositoryPgLayer = Layer.effect(
  TimeEntryLookupRepository,
  Effect.gen(function* () {
    const database = yield* Database;
    const workspaceActor = yield* WorkspaceActor;

    const findTimer = SqlSchema.findOneOption({
      Request: WorkspaceMemberId,
      Result: TimerRow,
      execute: (workspaceMemberId) =>
        database.drizzle
          .select()
          .from(timeEntriesTable)
          .where(
            and(
              eq(timeEntriesTable.workspaceId, workspaceActor.workspaceId),
              eq(timeEntriesTable.workspaceMemberId, workspaceMemberId),
              isNull(timeEntriesTable.stoppedAt)
            )
          )
          .limit(1)
          .execute(),
    });

    return TimeEntryLookupRepository.of({
      findTimer: Effect.fn("TimeEntryLookupRepository.findTimer")(
        function* (workspaceMemberId) {
          return yield* findTimer(workspaceMemberId).pipe(Effect.orDie);
        }
      ),
    });
  })
);
