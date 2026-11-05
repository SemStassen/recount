import {
  Database,
  hourlyRatesTable,
  DatabaseScope,
  withDatabaseScope,
} from "@recount/db";
import {
  HourlyRate,
  HourlyRateAmountFromString,
} from "@recount/domain/billing";
import type { HourlyRateTarget } from "@recount/domain/billing";
import { HourlyRateRow } from "@recount/domain/billing/ports";
import type { Workspace } from "@recount/domain/workspace";
import { Effect, Schema } from "effect";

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

  const hourlyRate = HourlyRate.make({
    target,
    amount: yield* Schema.decodeEffect(HourlyRateAmountFromString)(amount),
  });

  const row = yield* Schema.encodeEffect(HourlyRateRow)(hourlyRate);

  yield* database.drizzle
    .insert(hourlyRatesTable)
    .values({ ...row, workspaceId: workspace.id })
    .execute()
    .pipe(
      withDatabaseScope(
        DatabaseScope.cases.Workspace.make({ workspaceId: workspace.id })
      )
    );

  return hourlyRate;
});
