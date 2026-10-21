import { Database, historyEntriesTable } from "@recount/db";
import { HistoryRepository, WorkspaceActor } from "@recount/kernel";
import { Effect, Layer, Schema } from "effect";
import { SqlSchema } from "effect/sql";

export const HistoryRepositoryPgLayer = Layer.effect(
  HistoryRepository,
  Effect.gen(function* () {
    const database = yield* Database;
    const workspaceActor = yield* WorkspaceActor;

    const insertEntry = SqlSchema.void({
      Request: Schema.Struct({
        entityType: Schema.String,
        entityId: Schema.String,
        change: Schema.Unknown,
      }),
      execute: (entry) =>
        database.drizzle
          .insert(historyEntriesTable)
          .values({
            ...entry,
            workspaceId: workspaceActor.workspaceId,
            workspaceMemberId: workspaceActor.workspaceMemberId,
          })
          .execute(),
    });

    return HistoryRepository.of({
      append: Effect.fn("HistoryRepository.append")(function* (entry) {
        return yield* insertEntry(entry).pipe(Effect.orDie);
      }),
    });
  })
);
