import { Database, spendsTable } from "@recount/db";
import { MoneyAmountFromString } from "@recount/domain/billing";
import { Spend } from "@recount/domain/spend";
import type { SpendPeriod, SpendTarget } from "@recount/domain/spend";
import type { Workspace } from "@recount/domain/workspace";
import { generateUuid, SpendId, Transaction } from "@recount/kernel";
import { Effect, Schema } from "effect";

import { SpendRow } from "#capabilities/spend/adapters";

export const seedSpend = Effect.fnUntraced(function* ({
  workspace,
  target,
  period,
  amount,
  vendor,
}: {
  readonly workspace: Workspace;
  readonly target: SpendTarget;
  readonly period: SpendPeriod;
  readonly amount: string;
  readonly vendor: string;
}) {
  const database = yield* Database;
  const transaction = yield* Transaction;

  const spend = Spend.make({
    id: SpendId.make(generateUuid()),
    target,
    period,
    amount: yield* Schema.decodeEffect(MoneyAmountFromString)(amount),
    vendor: Spend.fields.vendor.make(vendor),
  });

  const row = yield* Schema.encodeEffect(SpendRow)(spend);

  yield* transaction.withTransaction(workspace.id)(
    database.drizzle
      .insert(spendsTable)
      .values({ ...row, workspaceId: workspace.id })
      .execute()
  );

  return spend;
});
