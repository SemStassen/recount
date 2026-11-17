import { Database, spendsTable } from "@recount/db";
import {
  Spend,
  SpendAmountFromString,
  SpendVendor,
} from "@recount/domain/spend";
import type { SpendTarget } from "@recount/domain/spend";
import type { Workspace } from "@recount/domain/workspace";
import { generateUuid, SpendId, Transaction } from "@recount/kernel";
import { Effect, Schema } from "effect";

import { SpendRow } from "#capabilities/spend/adapters";

export const seedSpend = Effect.fnUntraced(function* ({
  workspace,
  target,
  period,
  amount,
  vendor = "Test vendor",
}: {
  readonly workspace: Workspace;
  readonly target: SpendTarget;
  readonly period: Spend["period"];
  readonly amount: string;
  readonly vendor?: string;
}) {
  const database = yield* Database;
  const transaction = yield* Transaction;

  const spend = Spend.make({
    id: SpendId.make(generateUuid()),
    target,
    period,
    amount: yield* Schema.decodeEffect(SpendAmountFromString)(amount),
    vendor: SpendVendor.make(vendor),
    notes: "",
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
