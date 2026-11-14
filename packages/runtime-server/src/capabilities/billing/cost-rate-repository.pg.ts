import { costRatesTable, Database } from "@recount/db";
import { CostRateRepository } from "@recount/domain/billing/ports";
import { WorkspaceActor } from "@recount/kernel";
import { and, eq, isNull } from "drizzle-orm";
import { Effect, Layer } from "effect";
import { SqlSchema } from "effect/sql";

import {
  CostRateRow,
  CostRateTargetColumns,
  costRateTargetColumns,
} from "./cost-rate-row.ts";

export const costRateRepositoryPgLayer = Layer.effect(
  CostRateRepository,
  Effect.gen(function* () {
    const database = yield* Database;
    const workspaceActor = yield* WorkspaceActor;

    const upsertCostRate = SqlSchema.findOne({
      Request: CostRateRow,
      Result: CostRateRow,
      execute: (row) =>
        database.drizzle
          .insert(costRatesTable)
          .values({ ...row, workspaceId: workspaceActor.workspaceId })
          .onConflictDoUpdate({
            target: [
              costRatesTable.workspaceId,
              costRatesTable.workspaceMemberId,
            ],
            set: { amount: row.amount },
          })
          .returning()
          .execute(),
    });

    const deleteCostRate = SqlSchema.void({
      Request: CostRateTargetColumns,
      execute: ({ workspaceMemberId }) =>
        database.drizzle
          .delete(costRatesTable)
          .where(
            and(
              eq(costRatesTable.workspaceId, workspaceActor.workspaceId),
              workspaceMemberId === null
                ? isNull(costRatesTable.workspaceMemberId)
                : eq(costRatesTable.workspaceMemberId, workspaceMemberId)
            )
          )
          .execute(),
    });

    return CostRateRepository.of({
      upsert: Effect.fn("CostRateRepository.upsert")(function* (costRate) {
        return yield* upsertCostRate(costRate).pipe(Effect.orDie);
      }),
      delete: Effect.fn("CostRateRepository.delete")(function* (target) {
        return yield* deleteCostRate(costRateTargetColumns(target)).pipe(
          Effect.orDie
        );
      }),
    });
  })
);
