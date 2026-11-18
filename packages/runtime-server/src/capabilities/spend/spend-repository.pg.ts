import { Database, spendsTable } from "@recount/db";
import { SpendNotFoundError } from "@recount/domain/spend";
import { SpendRepository } from "@recount/domain/spend/ports";
import { SpendId, WorkspaceActor } from "@recount/kernel";
import { and, eq } from "drizzle-orm";
import { Effect, Layer } from "effect";
import { SqlSchema } from "effect/sql";

import { SpendRow } from "./spend-row.ts";

export const spendRepositoryPgLayer = Layer.effect(
  SpendRepository,
  Effect.gen(function* () {
    const database = yield* Database;
    const workspaceActor = yield* WorkspaceActor;

    const getSpendById = SqlSchema.findOneOption({
      Request: SpendId,
      Result: SpendRow,
      execute: (spendId) =>
        database.drizzle
          .select()
          .from(spendsTable)
          .where(
            and(
              eq(spendsTable.id, spendId),
              eq(spendsTable.workspaceId, workspaceActor.workspaceId)
            )
          )
          .limit(1)
          .execute(),
    });

    const insertSpend = SqlSchema.findOne({
      Request: SpendRow,
      Result: SpendRow,
      execute: (spend) =>
        database.drizzle
          .insert(spendsTable)
          .values({ ...spend, workspaceId: workspaceActor.workspaceId })
          .returning()
          .execute(),
    });

    const updateSpend = SqlSchema.findOne({
      Request: SpendRow,
      Result: SpendRow,
      execute: (spend) =>
        database.drizzle
          .update(spendsTable)
          .set(spend)
          .where(
            and(
              eq(spendsTable.id, spend.id),
              eq(spendsTable.workspaceId, workspaceActor.workspaceId)
            )
          )
          .returning()
          .execute(),
    });

    const deleteSpend = SqlSchema.void({
      Request: SpendId,
      execute: (spendId) =>
        database.drizzle
          .delete(spendsTable)
          .where(
            and(
              eq(spendsTable.id, spendId),
              eq(spendsTable.workspaceId, workspaceActor.workspaceId)
            )
          )
          .execute(),
    });

    return SpendRepository.of({
      getById: Effect.fn("SpendRepository.getById")(function* (id) {
        return yield* getSpendById(id).pipe(
          Effect.orDie,
          Effect.flatMap(
            Effect.fromOption(() => new SpendNotFoundError({ spendId: id }))
          )
        );
      }),
      insert: Effect.fn("SpendRepository.insert")(function* (spend) {
        return yield* insertSpend(spend).pipe(Effect.orDie);
      }),
      update: Effect.fn("SpendRepository.update")(function* (spend) {
        return yield* updateSpend(spend).pipe(Effect.orDie);
      }),
      delete: Effect.fn("SpendRepository.delete")(function* (spend) {
        return yield* deleteSpend(spend.id).pipe(Effect.orDie);
      }),
    });
  })
);
