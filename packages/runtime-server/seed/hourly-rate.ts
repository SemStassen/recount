import { Database, hourlyRatesTable } from "@recount/db";
import {
  HourlyRate,
  HourlyRateAmountFromString,
} from "@recount/domain/billing";
import type { HourlyRateTarget } from "@recount/domain/billing";
import type { Workspace } from "@recount/domain/workspace";
import { Transaction } from "@recount/kernel";
import { Effect, Schema } from "effect";

import { HourlyRateRow } from "#capabilities/billing/adapters";

export const seedHourlyRate = Effect.fnUntraced(function* ({
  workspace,
  target,
  amount,
}: {
  readonly workspace: Workspace;
  readonly target: HourlyRateTarget;
  readonly amount: string;
}) {
  const database = yield* Database;
  const transaction = yield* Transaction;

  const hourlyRate = HourlyRate.make({
    target,
    amount: yield* Schema.decodeEffect(HourlyRateAmountFromString)(amount),
  });

  const row = yield* Schema.encodeEffect(HourlyRateRow)(hourlyRate);

  yield* transaction.withTransaction(workspace.id)(
    database.drizzle
      .insert(hourlyRatesTable)
      .values({ ...row, workspaceId: workspace.id })
      .execute()
  );

  return hourlyRate;
});
