import { costRatesTable, Database } from "@recount/db";
import { CostRate, HourlyRateAmountFromString } from "@recount/domain/billing";
import type { CostRateTarget } from "@recount/domain/billing";
import type { Workspace } from "@recount/domain/workspace";
import { Transaction } from "@recount/kernel";
import { Effect, Schema } from "effect";

import { CostRateRow } from "#capabilities/billing/adapters";

export const seedCostRate = Effect.fnUntraced(function* ({
  workspace,
  target,
  amount,
}: {
  readonly workspace: Workspace;
  readonly target: CostRateTarget;
  readonly amount: string;
}) {
  const database = yield* Database;
  const transaction = yield* Transaction;

  const costRate = CostRate.make({
    target,
    amount: yield* Schema.decodeEffect(HourlyRateAmountFromString)(amount),
  });

  const row = yield* Schema.encodeEffect(CostRateRow)(costRate);

  yield* transaction.withTransaction(workspace.id)(
    database.drizzle
      .insert(costRatesTable)
      .values({ ...row, workspaceId: workspace.id })
      .execute()
  );

  return costRate;
});
