import { Database, timeEntriesTable } from "@recount/db";
import {
  TimeEntryLookupRepository,
  TimeEntryRow,
} from "@recount/domain/time-tracking/ports";
import { WorkspaceActor, WorkspaceMemberId } from "@recount/kernel";
import { and, eq, isNull } from "drizzle-orm";
import { Effect, Layer } from "effect";
import { SqlSchema } from "effect/sql";

export const TimeEntryLookupRepositoryPgLayer = Layer.effect(
  TimeEntryLookupRepository,
  Effect.gen(function* () {
    const database = yield* Database;
    const workspaceActor = yield* WorkspaceActor;

    const findActiveTimer = SqlSchema.findOneOption({
      Request: WorkspaceMemberId,
      Result: TimeEntryRow,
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
      findActiveTimer: Effect.fn("TimeEntryLookupRepository.findActiveTimer")(
        function* (workspaceMemberId) {
          return yield* findActiveTimer(workspaceMemberId).pipe(Effect.orDie);
        }
      ),
    });
  })
);
